package middleware

import (
	"bytes"
	"context"
	"errors"
	"log"
	"net/http"
	"sync"
	"time"

	"osn-lms/internal/httpx"
)

type timeoutWriter struct {
	mu          sync.Mutex
	header      http.Header
	status      int
	body        bytes.Buffer
	wroteHeader bool
}

func newTimeoutWriter() *timeoutWriter {
	return &timeoutWriter{header: make(http.Header)}
}

func (tw *timeoutWriter) Header() http.Header {
	return tw.header
}

func (tw *timeoutWriter) WriteHeader(status int) {
	tw.mu.Lock()
	defer tw.mu.Unlock()
	if tw.wroteHeader {
		return
	}
	tw.wroteHeader = true
	tw.status = status
}

func (tw *timeoutWriter) Write(p []byte) (int, error) {
	tw.mu.Lock()
	defer tw.mu.Unlock()
	if !tw.wroteHeader {
		tw.wroteHeader = true
		tw.status = http.StatusOK
	}
	return tw.body.Write(p)
}

func (tw *timeoutWriter) writeTo(w http.ResponseWriter) {
	tw.mu.Lock()
	defer tw.mu.Unlock()

	dst := w.Header()
	for key, values := range tw.header {
		dst[key] = append([]string(nil), values...)
	}
	status := tw.status
	if status == 0 {
		status = http.StatusOK
	}
	w.WriteHeader(status)
	if tw.body.Len() > 0 {
		_, _ = w.Write(tw.body.Bytes())
	}
}

// Timeout cancels the request context after timeout and returns a JSON 504
// response only when the handler has not completed yet. The handler writes to
// a buffered response writer, so a late write can never trigger a second
// WriteHeader on the real ResponseWriter.
func Timeout(timeout time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if timeout <= 0 {
				next.ServeHTTP(w, r)
				return
			}

			start := time.Now()
			ctx, cancel := context.WithTimeout(r.Context(), timeout)
			defer cancel()

			tw := newTimeoutWriter()
			done := make(chan struct{})
			panicCh := make(chan any, 1)

			go func() {
				defer func() {
					if recovered := recover(); recovered != nil {
						panicCh <- recovered
					}
				}()
				next.ServeHTTP(tw, r.WithContext(ctx))
				close(done)
			}()

			select {
			case <-done:
				tw.writeTo(w)
			case recovered := <-panicCh:
				panic(recovered)
			case <-ctx.Done():
				select {
				case <-done:
					tw.writeTo(w)
				case recovered := <-panicCh:
					panic(recovered)
				default:
					if errors.Is(ctx.Err(), context.DeadlineExceeded) {
						log.Printf(
							"http: request timeout method=%s path=%s duration=%s",
							r.Method,
							r.URL.Path,
							time.Since(start).Round(time.Millisecond),
						)
						httpx.WriteError(w, http.StatusGatewayTimeout, "Permintaan melebihi batas waktu. Silakan coba lagi.")
					}
				}
			}
		})
	}
}
