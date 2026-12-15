package handlers

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"osn-lms/internal/httpx"
	"osn-lms/internal/middleware"
)

const (
	maxUploadBytes    = 1 << 20
	multipartOverhead = 1 << 20
)

var allowedImageTypes = map[string]string{
	"image/webp": ".webp",
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/gif":  ".gif",
}

// UploadHandler proxies compressed images to Supabase Storage using the
// server-only service role key.
type UploadHandler struct {
	supabaseURL string
	serviceKey  string
	client      *http.Client
}

func NewUploadHandler(supabaseURL, serviceKey string) *UploadHandler {
	return &UploadHandler{
		supabaseURL: strings.TrimRight(supabaseURL, "/"),
		serviceKey:  serviceKey,
		client:      &http.Client{Timeout: 20 * time.Second},
	}
}

// Upload accepts a multipart image (field "file", max 1 MB) and forwards it to
// the requested bucket. Students may only use "avatars"; admins may use both.
// POST /api/upload
func (h *UploadHandler) Upload(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}
	if h.supabaseURL == "" || h.serviceKey == "" {
		httpx.WriteError(w, http.StatusInternalServerError, "Fitur unggah belum dikonfigurasi.")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+multipartOverhead)
	if err := r.ParseMultipartForm(maxUploadBytes + multipartOverhead); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httpx.WriteError(w, http.StatusRequestEntityTooLarge, "Ukuran file maksimal 1 MB.")
			return
		}
		httpx.WriteError(w, http.StatusBadRequest, "Form unggah tidak valid.")
		return
	}

	bucket := strings.TrimSpace(r.FormValue("bucket"))
	if bucket == "" {
		bucket = strings.TrimSpace(r.URL.Query().Get("bucket"))
	}
	switch bucket {
	case "avatars", "lesson-assets":
	default:
		httpx.WriteError(w, http.StatusBadRequest, "Bucket harus 'avatars' atau 'lesson-assets'.")
		return
	}
	if current.Role == "student" && bucket != "avatars" {
		httpx.WriteError(w, http.StatusForbidden, "Siswa hanya boleh mengunggah foto profil.")
		return
	}
	if current.Role != "student" && current.Role != "admin" {
		httpx.WriteError(w, http.StatusForbidden, "Anda tidak memiliki akses unggah.")
		return
	}

	file, _, err := r.FormFile("file")
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "File gambar wajib diunggah pada field 'file'.")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxUploadBytes+1))
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Gagal membaca file.")
		return
	}
	if len(data) == 0 {
		httpx.WriteError(w, http.StatusBadRequest, "File gambar kosong.")
		return
	}
	if len(data) > maxUploadBytes {
		httpx.WriteError(w, http.StatusRequestEntityTooLarge, "Ukuran file maksimal 1 MB.")
		return
	}

	contentType := http.DetectContentType(data)
	extension, allowed := allowedImageTypes[contentType]
	if !allowed {
		httpx.WriteError(w, http.StatusBadRequest, "Format gambar harus WebP, JPEG, PNG, atau GIF.")
		return
	}

	random := make([]byte, 12)
	if _, err := rand.Read(random); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat nama file.")
		return
	}
	path := fmt.Sprintf("%s/%s%s", current.ID, hex.EncodeToString(random), extension)

	uploadURL := fmt.Sprintf("%s/storage/v1/object/%s/%s", h.supabaseURL, bucket, path)
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, uploadURL, bytes.NewReader(data))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal menyiapkan unggahan.")
		return
	}
	req.Header.Set("Authorization", "Bearer "+h.serviceKey)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("x-upsert", "false")

	res, err := h.client.Do(req)
	if err != nil {
		log.Printf("upload: supabase request failed: %v", err)
		httpx.WriteError(w, http.StatusBadGateway, "Gagal menghubungi storage.")
		return
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(res.Body, 2048))
		log.Printf("upload: supabase rejected upload: status=%d body=%s", res.StatusCode, strings.TrimSpace(string(body)))
		httpx.WriteError(w, http.StatusBadGateway, "Gagal mengunggah gambar ke storage.")
		return
	}

	publicURL := fmt.Sprintf("%s/storage/v1/object/public/%s/%s", h.supabaseURL, bucket, path)
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{
		"url":    publicURL,
		"bucket": bucket,
		"path":   path,
	})
}
