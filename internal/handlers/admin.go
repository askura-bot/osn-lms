package handlers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"osn-lms/internal/auth"
	"osn-lms/internal/httpx"
	"osn-lms/internal/store"
)

// AdminHandler implements the admin student-management endpoints.
type AdminHandler struct {
	students *store.StudentStore
	schools  *store.SchoolStore
}

func NewAdminHandler(students *store.StudentStore, schools *store.SchoolStore) *AdminHandler {
	return &AdminHandler{students: students, schools: schools}
}

// ListStudents returns all students with their school name.
// GET /api/admin/students?status=&school_id=
func (h *AdminHandler) ListStudents(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && !canFilterStatus(status) {
		httpx.WriteError(w, http.StatusBadRequest, "Status filter harus salah satu dari: pending, approved, rejected, suspended.")
		return
	}

	schoolID := strings.TrimSpace(r.URL.Query().Get("school_id"))
	if schoolID != "" && !isUUID(schoolID) {
		httpx.WriteError(w, http.StatusBadRequest, "school_id tidak valid.")
		return
	}

	students, err := h.students.ListStudents(r.Context(), status, schoolID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar siswa.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"students": students,
		"total":    len(students),
	})
}

// UpdateStatus approves, suspends, or returns a student to pending.
// PATCH /api/admin/students/{id}/status
func (h *AdminHandler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
	id, ok := studentIDFromPath(w, r)
	if !ok {
		return
	}

	var body struct {
		Status string `json:"status"`
	}
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	status := strings.TrimSpace(body.Status)
	if !canAdminSetStatus(status) {
		httpx.WriteError(w, http.StatusBadRequest, "Status harus salah satu dari: approved, suspended, pending.")
		return
	}

	user, err := h.students.UpdateStatus(r.Context(), id, status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusNotFound, "Siswa tidak ditemukan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengubah status siswa.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": user})
}

// UpdateSchool corrects a student's school after a wrong onboarding choice.
// PATCH /api/admin/students/{id}/school
func (h *AdminHandler) UpdateSchool(w http.ResponseWriter, r *http.Request) {
	id, ok := studentIDFromPath(w, r)
	if !ok {
		return
	}

	var body struct {
		SchoolID string `json:"school_id"`
	}
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	schoolID := strings.TrimSpace(body.SchoolID)
	if !isUUID(schoolID) {
		httpx.WriteError(w, http.StatusBadRequest, "school_id tidak valid.")
		return
	}

	exists, err := h.schools.ActiveExists(r.Context(), schoolID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memeriksa sekolah.")
		return
	}
	if !exists {
		httpx.WriteError(w, http.StatusBadRequest, "Sekolah tidak ditemukan atau tidak aktif.")
		return
	}

	user, err := h.students.UpdateSchool(r.Context(), id, schoolID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusNotFound, "Siswa tidak ditemukan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengubah sekolah siswa.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": user})
}

// UpdateCredentials changes a student's username and/or resets their password.
// PATCH /api/admin/students/{id}/credentials
func (h *AdminHandler) UpdateCredentials(w http.ResponseWriter, r *http.Request) {
	id, ok := studentIDFromPath(w, r)
	if !ok {
		return
	}

	var body struct {
		Username *string `json:"username"`
		Password *string `json:"password"`
	}
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	if body.Username == nil && body.Password == nil {
		httpx.WriteError(w, http.StatusBadRequest, "Minimal satu dari username atau password harus diisi.")
		return
	}

	var username *string
	if body.Username != nil {
		value := strings.TrimSpace(*body.Username)
		if message, valid := validateUsername(value); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
		username = &value
	}

	var passwordHash *string
	if body.Password != nil {
		if message, valid := validatePassword(*body.Password); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
		hash, err := auth.HashPassword(*body.Password)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Gagal memproses password.")
			return
		}
		passwordHash = &hash
	}

	user, err := h.students.UpdateCredentials(r.Context(), id, username, passwordHash)
	if err != nil {
		if store.IsUniqueViolation(err) {
			httpx.WriteError(w, http.StatusConflict, "Username sudah digunakan.")
			return
		}
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusNotFound, "Siswa tidak ditemukan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memperbarui kredensial siswa.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": user})
}

func studentIDFromPath(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "ID siswa tidak valid.")
		return "", false
	}
	return id, true
}
