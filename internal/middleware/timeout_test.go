package middleware

import (
	"bytes"
	"encoding/json"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

type countingResponseWriter struct {
	*httptest.ResponseRecorder
	mu           sync.Mutex
	headerWrites int
}

func (w *countingResponseWriter) WriteHeader(status int) {
	w.mu.Lock()
	w.headerWrites++
	w.mu.Unlock()
	w.ResponseRecorder.WriteHeader(status)
}

func (w *countingResponseWriter) headerWriteCount() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.headerWrites
}

func TestTimeoutPassesThroughCompletedResponse(t *testing.T) {
	handler := Timeout(time.Second)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/test", nil))

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusCreated)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/json" {
		t.Fatalf("Content-Type = %q, want application/json", got)
	}
	if got := rec.Body.String(); got != `{"ok":true}` {
		t.Fatalf("body = %q, want %q", got, `{"ok":true}`)
	}
}

func TestTimeoutReturnsSingleJSONGatewayTimeout(t *testing.T) {
	var logBuffer bytes.Buffer
	previousOutput := log.Writer()
	log.SetOutput(&logBuffer)
	defer log.SetOutput(previousOutput)

	finished := make(chan struct{})
	handler := Timeout(20 * time.Millisecond)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-r.Context().Done()
		time.Sleep(30 * time.Millisecond)
		http.Error(w, "late handler failure", http.StatusInternalServerError)
		close(finished)
	}))

	rec := &countingResponseWriter{ResponseRecorder: httptest.NewRecorder()}
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/slow-endpoint", nil))

	<-finished

	if rec.Code != http.StatusGatewayTimeout {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusGatewayTimeout)
	}
	if rec.headerWriteCount() != 1 {
		t.Fatalf("underlying WriteHeader calls = %d, want 1", rec.headerWriteCount())
	}
	if got := rec.Header().Get("Content-Type"); !strings.HasPrefix(got, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", got)
	}
	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode timeout body: %v", err)
	}
	if got := payload["error"]; got != "Permintaan melebihi batas waktu. Silakan coba lagi." {
		t.Fatalf("error = %q", got)
	}
	logged := logBuffer.String()
	for _, want := range []string{"method=GET", "path=/api/slow-endpoint", "duration="} {
		if !strings.Contains(logged, want) {
			t.Fatalf("timeout log %q does not contain %q", logged, want)
		}
	}
}

func TestTimeoutPropagatesHandlerPanic(t *testing.T) {
	handler := Timeout(time.Second)(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("boom")
	}))

	defer func() {
		if recovered := recover(); recovered != "boom" {
			t.Fatalf("recovered = %v, want boom", recovered)
		}
	}()
	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/panic", nil))
}
