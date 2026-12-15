package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"osn-lms/internal/httpx"
	"osn-lms/internal/middleware"
	"osn-lms/internal/store"
)

// StudentHandler implements onboarding, self-service profile, leaderboard, and
// the lightweight curriculum navigation tree.
type StudentHandler struct {
	users      *store.UserStore
	students   *store.StudentStore
	schools    *store.SchoolStore
	curriculum *store.CurriculumStore
}

func NewStudentHandler(users *store.UserStore, students *store.StudentStore, schools *store.SchoolStore, curriculum *store.CurriculumStore) *StudentHandler {
	return &StudentHandler{users: users, students: students, schools: schools, curriculum: curriculum}
}

// PublicSchools lists active schools for the onboarding dropdown.
// GET /api/schools/public
func (h *StudentHandler) PublicSchools(w http.ResponseWriter, r *http.Request) {
	schools, err := h.schools.ListActive(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar sekolah.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"schools": schools})
}

type onboardRequest struct {
	FullName  string  `json:"full_name"`
	Class     string  `json:"class"`
	SchoolID  string  `json:"school_id"`
	AvatarURL *string `json:"avatar_url"`
}

// Onboarding saves the first-time profile and permanently locks school_id.
// POST /api/student/onboarding
func (h *StudentHandler) Onboarding(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}
	if current.Role != "student" {
		httpx.WriteError(w, http.StatusForbidden, "Endpoint ini khusus siswa.")
		return
	}
	if current.IsProfileCompleted {
		httpx.WriteError(w, http.StatusConflict, "Profil sudah dilengkapi. Gunakan endpoint profil untuk mengubah data.")
		return
	}

	var body onboardRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	fullName := strings.TrimSpace(body.FullName)
	if message, valid := validateFullName(fullName); !valid {
		httpx.WriteError(w, http.StatusBadRequest, message)
		return
	}

	class := strings.ToUpper(strings.TrimSpace(body.Class))
	if message, valid := validateClass(class); !valid {
		httpx.WriteError(w, http.StatusBadRequest, message)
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

	var avatarURL *string
	if body.AvatarURL != nil {
		value := strings.TrimSpace(*body.AvatarURL)
		if message, valid := validateAvatarURL(value); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
		if value != "" {
			avatarURL = &value
		}
	}

	if _, err := h.students.CompleteOnboarding(r.Context(), current.ID, fullName, class, schoolID, avatarURL); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusConflict, "Profil sudah dilengkapi atau akun tidak memenuhi syarat onboarding.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal menyimpan profil.")
		return
	}

	profile, err := h.users.GetProfile(r.Context(), current.ID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Profil tersimpan, tetapi gagal dimuat ulang.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": profile})
}

type profileUpdateRequest struct {
	FullName  *string          `json:"full_name"`
	Class     *string          `json:"class"`
	AvatarURL *string          `json:"avatar_url"`
	Username  *json.RawMessage `json:"username"`
	Password  *json.RawMessage `json:"password"`
	SchoolID  *json.RawMessage `json:"school_id"`
}

// UpdateProfile lets a student edit only full_name, class, and avatar_url.
// PUT /api/student/profile
func (h *StudentHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}
	if current.Role != "student" {
		httpx.WriteError(w, http.StatusForbidden, "Endpoint ini khusus siswa.")
		return
	}
	if !current.IsProfileCompleted {
		httpx.WriteError(w, http.StatusConflict, "Lengkapi profil terlebih dahulu melalui onboarding.")
		return
	}

	var body profileUpdateRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	for name, attempted := range map[string]*json.RawMessage{
		"username":  body.Username,
		"password":  body.Password,
		"school_id": body.SchoolID,
	} {
		if attempted != nil {
			httpx.WriteError(w, http.StatusBadRequest, "Field "+name+" tidak dapat diubah oleh siswa.")
			return
		}
	}

	if body.FullName == nil && body.Class == nil && body.AvatarURL == nil {
		httpx.WriteError(w, http.StatusBadRequest, "Tidak ada data yang diperbarui.")
		return
	}

	if current.FullName == nil || current.Class == nil {
		httpx.WriteError(w, http.StatusConflict, "Profil belum lengkap. Selesaikan onboarding terlebih dahulu.")
		return
	}

	fullName := strings.TrimSpace(*current.FullName)
	if body.FullName != nil {
		fullName = strings.TrimSpace(*body.FullName)
		if message, valid := validateFullName(fullName); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
	}

	class := *current.Class
	if body.Class != nil {
		class = strings.ToUpper(strings.TrimSpace(*body.Class))
		if message, valid := validateClass(class); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
	}

	avatarURL := current.AvatarURL
	if body.AvatarURL != nil {
		value := strings.TrimSpace(*body.AvatarURL)
		if message, valid := validateAvatarURL(value); !valid {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
		if value == "" {
			avatarURL = nil
		} else {
			avatarURL = &value
		}
	}

	if _, err := h.students.UpdateProfile(r.Context(), current.ID, fullName, class, avatarURL); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusConflict, "Profil belum lengkap. Selesaikan onboarding terlebih dahulu.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memperbarui profil.")
		return
	}

	profile, err := h.users.GetProfile(r.Context(), current.ID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Profil tersimpan, tetapi gagal dimuat ulang.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": profile})
}

// Leaderboard ranks approved students in the caller's own school.
// GET /api/student/leaderboard
func (h *StudentHandler) Leaderboard(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}
	if current.Role != "student" {
		httpx.WriteError(w, http.StatusForbidden, "Endpoint ini khusus siswa.")
		return
	}
	if current.SchoolID == nil || *current.SchoolID == "" || !current.IsProfileCompleted {
		httpx.WriteError(w, http.StatusConflict, "Lengkapi profil terlebih dahulu untuk melihat leaderboard.")
		return
	}

	entries, err := h.students.Leaderboard(r.Context(), *current.SchoolID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil leaderboard.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"school_id":   *current.SchoolID,
		"leaderboard": entries,
	})
}

// Tree returns the student's published-only navigation tree without any lesson
// content, so switching lessons stays instant.
// GET /api/student/tree
func (h *StudentHandler) Tree(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}
	if current.Role != "student" {
		httpx.WriteError(w, http.StatusForbidden, "Endpoint ini khusus siswa.")
		return
	}
	if current.SchoolID == nil || *current.SchoolID == "" || !current.IsProfileCompleted {
		httpx.WriteError(w, http.StatusConflict, "Lengkapi profil terlebih dahulu untuk membuka kurikulum.")
		return
	}

	categories, err := h.curriculum.StudentTree(r.Context(), *current.SchoolID, current.ID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil kurikulum.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"school_id":  *current.SchoolID,
		"categories": categories,
	})
}
