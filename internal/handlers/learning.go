package handlers

import (
	"errors"
	"net/http"

	"osn-lms/internal/httpx"
	"osn-lms/internal/middleware"
	"osn-lms/internal/models"
	"osn-lms/internal/store"
)

// LearningHandler implements the student lesson interaction endpoints.
type LearningHandler struct {
	store *store.LearningStore
}

func NewLearningHandler(learning *store.LearningStore) *LearningHandler {
	return &LearningHandler{store: learning}
}

// GetLesson returns the split-screen lesson payload. Answer key, explanation,
// and locked hints are never serialized before the lesson is solved.
// GET /api/student/lessons/{id}
func (h *LearningHandler) GetLesson(w http.ResponseWriter, r *http.Request) {
	current, ok := learningStudent(w, r)
	if !ok {
		return
	}
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}

	lesson, err := h.store.GetLesson(r.Context(), id, current.ID, *current.SchoolID)
	if err != nil {
		if errors.Is(err, store.ErrLessonUnavailable) {
			httpx.WriteError(w, http.StatusNotFound, "Materi tidak ditemukan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil materi.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"lesson": lesson})
}

// UnlockHint opens exactly the next sequential hint.
// POST /api/student/lessons/{id}/unlock-hint
func (h *LearningHandler) UnlockHint(w http.ResponseWriter, r *http.Request) {
	current, ok := learningStudent(w, r)
	if !ok {
		return
	}
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}

	hint, err := h.store.UnlockHint(r.Context(), id, current.ID, *current.SchoolID)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrLessonUnavailable):
			httpx.WriteError(w, http.StatusNotFound, "Materi tidak ditemukan.")
		case errors.Is(err, store.ErrHintsExhausted):
			httpx.WriteError(w, http.StatusConflict, "Semua petunjuk sudah dibuka.")
		case errors.Is(err, store.ErrLessonSummary):
			httpx.WriteError(w, http.StatusConflict, "Materi rangkuman tidak memiliki petunjuk pengerjaan.")
		default:
			httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuka petunjuk.")
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, hint)
}

// Submit checks the student's answer with cooldown and snapshot scoring.
// POST /api/student/lessons/{id}/submit
func (h *LearningHandler) Submit(w http.ResponseWriter, r *http.Request) {
	current, ok := learningStudent(w, r)
	if !ok {
		return
	}
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}

	var body struct {
		Answer string `json:"answer"`
	}
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	answer := store.NormalizeAnswer(body.Answer)
	if answer == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Jawaban wajib diisi.")
		return
	}

	result, err := h.store.SubmitAnswer(r.Context(), id, current.ID, *current.SchoolID, answer)
	if err != nil {
		if errors.Is(err, store.ErrLessonUnavailable) {
			httpx.WriteError(w, http.StatusNotFound, "Materi tidak ditemukan.")
			return
		}
		if errors.Is(err, store.ErrLessonSummary) {
			httpx.WriteError(w, http.StatusConflict, "Materi rangkuman tidak memiliki soal latihan.")
			return
		}
		if errors.Is(err, store.ErrAlreadySolved) {
			httpx.WriteJSON(w, http.StatusConflict, map[string]any{
				"error":     "Materi ini sudah diselesaikan.",
				"is_solved": true,
			})
			return
		}
		var cooldown *store.CooldownError
		if errors.As(err, &cooldown) {
			httpx.WriteJSON(w, http.StatusTooManyRequests, map[string]any{
				"error":            "Terlalu banyak percobaan. Tunggu sebentar lagi.",
				"cooldown_seconds": cooldown.Seconds,
				"is_correct":       false,
			})
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memeriksa jawaban.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, result)
}

// Complete marks a Materi Rangkuman solved and awards 1 point. It is a POST
// endpoint because GET is also used for client-side prefetching.
// POST /api/student/lessons/{id}/complete
func (h *LearningHandler) Complete(w http.ResponseWriter, r *http.Request) {
	current, ok := learningStudent(w, r)
	if !ok {
		return
	}
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}

	result, err := h.store.CompleteSummary(r.Context(), id, current.ID, *current.SchoolID)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrLessonUnavailable):
			httpx.WriteError(w, http.StatusNotFound, "Materi tidak ditemukan.")
		case errors.Is(err, store.ErrLessonNotSummary):
			httpx.WriteError(w, http.StatusConflict, "Materi ini memiliki soal latihan dan tidak dapat diselesaikan otomatis.")
		default:
			httpx.WriteError(w, http.StatusInternalServerError, "Gagal menyelesaikan materi.")
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, result)
}

func learningStudent(w http.ResponseWriter, r *http.Request) (*models.User, bool) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return nil, false
	}
	if current.Role != "student" {
		httpx.WriteError(w, http.StatusForbidden, "Endpoint ini khusus siswa.")
		return nil, false
	}
	if current.SchoolID == nil || *current.SchoolID == "" || !current.IsProfileCompleted {
		httpx.WriteError(w, http.StatusConflict, "Lengkapi profil terlebih dahulu untuk membuka materi.")
		return nil, false
	}
	return current, true
}
