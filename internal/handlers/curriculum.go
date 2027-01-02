package handlers

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"osn-lms/internal/httpx"
	"osn-lms/internal/models"
	"osn-lms/internal/richtext"
	"osn-lms/internal/store"
)

const (
	maxLessonBodyBytes = 4 << 20
	maxHintsPerLesson  = 50
	maxHintTextRunes   = 5000
	maxHintHTMLRunes   = 100_000
)

// CurriculumHandler implements admin CRUD for the four curriculum levels plus
// cross-school duplication.
type CurriculumHandler struct {
	store *store.CurriculumStore
}

func NewCurriculumHandler(curriculum *store.CurriculumStore) *CurriculumHandler {
	return &CurriculumHandler{store: curriculum}
}

// -----------------------------------------------------------------------------
// Schools
// -----------------------------------------------------------------------------

func (h *CurriculumHandler) ListSchools(w http.ResponseWriter, r *http.Request) {
	schools, err := h.store.ListSchools(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar sekolah.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"schools": schools})
}

type schoolRequest struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
	IsActive    *bool   `json:"is_active"`
}

func (h *CurriculumHandler) CreateSchool(w http.ResponseWriter, r *http.Request) {
	var body schoolRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	name, ok := validateFolderTitle(body.Name, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama sekolah wajib diisi dan maksimal 150 karakter.")
		return
	}
	isActive := true
	if body.IsActive != nil {
		isActive = *body.IsActive
	}

	school, err := h.store.CreateSchool(r.Context(), name, trimOptional(body.Description), isActive)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat sekolah.")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"school": school})
}

func (h *CurriculumHandler) UpdateSchool(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "sekolah")
	if !ok {
		return
	}

	var body schoolRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	name, ok := validateFolderTitle(body.Name, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama sekolah wajib diisi dan maksimal 150 karakter.")
		return
	}
	isActive := true
	if body.IsActive != nil {
		isActive = *body.IsActive
	}

	school, err := h.store.UpdateSchool(r.Context(), id, name, trimOptional(body.Description), isActive)
	if err != nil {
		writeStoreError(w, err, "sekolah")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"school": school})
}

func (h *CurriculumHandler) DeleteSchool(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "sekolah")
	if !ok {
		return
	}
	if err := h.store.DeleteSchool(r.Context(), id); err != nil {
		writeStoreError(w, err, "sekolah")
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

func (h *CurriculumHandler) ReorderSchools(w http.ResponseWriter, r *http.Request) {
	var body reorderRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	ids, ok := reorderIDs(w, body.IDs)
	if !ok {
		return
	}
	if err := h.store.ReorderSchools(r.Context(), ids); err != nil {
		writeReorderError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------

func (h *CurriculumHandler) ListCategories(w http.ResponseWriter, r *http.Request) {
	schoolID := strings.TrimSpace(r.URL.Query().Get("school_id"))
	if schoolID != "" && !isUUID(schoolID) {
		httpx.WriteError(w, http.StatusBadRequest, "school_id tidak valid.")
		return
	}
	categories, err := h.store.ListCategories(r.Context(), schoolID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar bidang.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"categories": categories, "total": len(categories)})
}

type categoryRequest struct {
	SchoolID string `json:"school_id"`
	Title    string `json:"title"`
}

func (h *CurriculumHandler) CreateCategory(w http.ResponseWriter, r *http.Request) {
	var body categoryRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	schoolID := strings.TrimSpace(body.SchoolID)
	if !isUUID(schoolID) {
		httpx.WriteError(w, http.StatusBadRequest, "school_id tidak valid.")
		return
	}
	if !h.requireSchool(w, r, schoolID) {
		return
	}
	title, ok := validateFolderTitle(body.Title, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama bidang wajib diisi dan maksimal 150 karakter.")
		return
	}

	category, err := h.store.CreateCategory(r.Context(), schoolID, title)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat bidang.")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"category": category})
}

func (h *CurriculumHandler) UpdateCategory(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "bidang")
	if !ok {
		return
	}
	var body categoryRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	title, ok := validateFolderTitle(body.Title, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama bidang wajib diisi dan maksimal 150 karakter.")
		return
	}

	category, err := h.store.UpdateCategory(r.Context(), id, title)
	if err != nil {
		writeStoreError(w, err, "bidang")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"category": category})
}

func (h *CurriculumHandler) DeleteCategory(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "bidang")
	if !ok {
		return
	}
	if err := h.store.DeleteCategory(r.Context(), id); err != nil {
		writeStoreError(w, err, "bidang")
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

func (h *CurriculumHandler) ReorderCategories(w http.ResponseWriter, r *http.Request) {
	var body reorderRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	schoolID := strings.TrimSpace(body.SchoolID)
	if !isUUID(schoolID) {
		httpx.WriteError(w, http.StatusBadRequest, "school_id tidak valid.")
		return
	}
	ids, ok := reorderIDs(w, body.IDs)
	if !ok {
		return
	}
	if err := h.store.ReorderCategories(r.Context(), schoolID, ids); err != nil {
		writeReorderError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

// -----------------------------------------------------------------------------
// Subcategories
// -----------------------------------------------------------------------------

func (h *CurriculumHandler) ListSubcategories(w http.ResponseWriter, r *http.Request) {
	categoryID := strings.TrimSpace(r.URL.Query().Get("category_id"))
	if categoryID != "" && !isUUID(categoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "category_id tidak valid.")
		return
	}
	subcategories, err := h.store.ListSubcategories(r.Context(), categoryID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar sub-bidang.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"subcategories": subcategories, "total": len(subcategories)})
}

type subcategoryRequest struct {
	CategoryID string `json:"category_id"`
	Title      string `json:"title"`
}

func (h *CurriculumHandler) CreateSubcategory(w http.ResponseWriter, r *http.Request) {
	var body subcategoryRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	categoryID := strings.TrimSpace(body.CategoryID)
	if !isUUID(categoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "category_id tidak valid.")
		return
	}
	exists, err := h.store.CategoryExists(r.Context(), categoryID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memeriksa bidang.")
		return
	}
	if !exists {
		httpx.WriteError(w, http.StatusBadRequest, "Bidang tidak ditemukan.")
		return
	}
	title, ok := validateFolderTitle(body.Title, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama sub-bidang wajib diisi dan maksimal 150 karakter.")
		return
	}

	subcategory, err := h.store.CreateSubcategory(r.Context(), categoryID, title)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat sub-bidang.")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"subcategory": subcategory})
}

func (h *CurriculumHandler) UpdateSubcategory(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "sub-bidang")
	if !ok {
		return
	}
	var body subcategoryRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	title, ok := validateFolderTitle(body.Title, 150)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Nama sub-bidang wajib diisi dan maksimal 150 karakter.")
		return
	}

	subcategory, err := h.store.UpdateSubcategory(r.Context(), id, title)
	if err != nil {
		writeStoreError(w, err, "sub-bidang")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"subcategory": subcategory})
}

func (h *CurriculumHandler) DeleteSubcategory(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "sub-bidang")
	if !ok {
		return
	}
	if err := h.store.DeleteSubcategory(r.Context(), id); err != nil {
		writeStoreError(w, err, "sub-bidang")
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

func (h *CurriculumHandler) ReorderSubcategories(w http.ResponseWriter, r *http.Request) {
	var body reorderRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	categoryID := strings.TrimSpace(body.CategoryID)
	if !isUUID(categoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "category_id tidak valid.")
		return
	}
	ids, ok := reorderIDs(w, body.IDs)
	if !ok {
		return
	}
	if err := h.store.ReorderSubcategories(r.Context(), categoryID, ids); err != nil {
		writeReorderError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

// -----------------------------------------------------------------------------
// Lessons
// -----------------------------------------------------------------------------

func (h *CurriculumHandler) ListLessons(w http.ResponseWriter, r *http.Request) {
	subcategoryID := strings.TrimSpace(r.URL.Query().Get("subcategory_id"))
	if subcategoryID != "" && !isUUID(subcategoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "subcategory_id tidak valid.")
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && !isLessonStatus(status) {
		httpx.WriteError(w, http.StatusBadRequest, "Status harus 'draft' atau 'published'.")
		return
	}

	lessons, err := h.store.ListLessons(r.Context(), subcategoryID, status)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal mengambil daftar materi.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"lessons": lessons, "total": len(lessons)})
}

func (h *CurriculumHandler) GetLesson(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}
	lesson, err := h.store.GetLesson(r.Context(), id)
	if err != nil {
		writeStoreError(w, err, "materi")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"lesson": lesson})
}

type lessonCreateRequest struct {
	SubcategoryID   string          `json:"subcategory_id"`
	Title           string          `json:"title"`
	Status          string          `json:"status"`
	OrderIndex      *int            `json:"order_index"`
	ContentJSON     json.RawMessage `json:"content_json"`
	ContentHTML     *string         `json:"content_html"`
	ProblemJSON     json.RawMessage `json:"problem_json"`
	ProblemHTML     *string         `json:"problem_html"`
	AnswerKey       string          `json:"answer_key"`
	ExplanationJSON json.RawMessage `json:"explanation_json"`
	ExplanationHTML *string         `json:"explanation_html"`
	Hints           []string        `json:"hints"`
}

func (h *CurriculumHandler) CreateLesson(w http.ResponseWriter, r *http.Request) {
	var body lessonCreateRequest
	if err := decodeJSONLimit(w, r, &body, maxLessonBodyBytes); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	subcategoryID := strings.TrimSpace(body.SubcategoryID)
	if !isUUID(subcategoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "subcategory_id tidak valid.")
		return
	}
	exists, err := h.store.SubcategoryExists(r.Context(), subcategoryID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memeriksa sub-bidang.")
		return
	}
	if !exists {
		httpx.WriteError(w, http.StatusBadRequest, "Sub-bidang tidak ditemukan.")
		return
	}

	status := "draft"
	if strings.TrimSpace(body.Status) != "" {
		status = strings.TrimSpace(body.Status)
	}
	if !isLessonStatus(status) {
		httpx.WriteError(w, http.StatusBadRequest, "Status harus 'draft' atau 'published'.")
		return
	}

	title := strings.TrimSpace(body.Title)
	if title == "" {
		if status == "published" {
			httpx.WriteError(w, http.StatusBadRequest, "Judul materi wajib diisi.")
			return
		}
		title = "Materi Baru (Draft)"
	}
	if utf8.RuneCountInString(title) > 200 {
		httpx.WriteError(w, http.StatusBadRequest, "Judul materi maksimal 200 karakter.")
		return
	}

	contentJSON, ok := jsonObject(body.ContentJSON)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "content_json harus berupa objek JSON.")
		return
	}
	problemJSON, ok := jsonObject(body.ProblemJSON)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "problem_json harus berupa objek JSON.")
		return
	}
	explanationJSON, ok := jsonObject(body.ExplanationJSON)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "explanation_json harus berupa objek JSON.")
		return
	}

	answerKey, ok := normalizeAnswerKeyValue(w, body.AnswerKey)
	if !ok {
		return
	}

	if status == "published" {
		if message := validatePublishedLesson(title, body.ContentHTML, body.ProblemHTML, answerKey); message != "" {
			httpx.WriteError(w, http.StatusBadRequest, message)
			return
		}
	}

	hints, ok := normalizedHints(w, body.Hints)
	if !ok {
		return
	}

	lesson, err := h.store.CreateLesson(r.Context(), store.LessonInput{
		SubcategoryID:   subcategoryID,
		Title:           title,
		Status:          status,
		OrderIndex:      body.OrderIndex,
		ContentJSON:     contentJSON,
		ContentHTML:     body.ContentHTML,
		ProblemJSON:     problemJSON,
		ProblemHTML:     body.ProblemHTML,
		AnswerKey:       answerKey,
		ExplanationJSON: explanationJSON,
		ExplanationHTML: body.ExplanationHTML,
		Hints:           hints,
	})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal menyimpan materi.")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"lesson": lesson})
}

type lessonUpdateRequest struct {
	Title           *string         `json:"title"`
	Status          *string         `json:"status"`
	ContentJSON     json.RawMessage `json:"content_json"`
	ContentHTML     *string         `json:"content_html"`
	ProblemJSON     json.RawMessage `json:"problem_json"`
	ProblemHTML     *string         `json:"problem_html"`
	AnswerKey       *string         `json:"answer_key"`
	ExplanationJSON json.RawMessage `json:"explanation_json"`
	ExplanationHTML *string         `json:"explanation_html"`
	Hints           *[]string       `json:"hints"`
}

func (h *CurriculumHandler) UpdateLesson(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}
	var body lessonUpdateRequest
	if err := decodeJSONLimit(w, r, &body, maxLessonBodyBytes); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	current, err := h.store.GetLesson(r.Context(), id)
	if err != nil {
		writeStoreError(w, err, "materi")
		return
	}

	patch, message, ok := buildLessonPatch(body, current)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, message)
		return
	}

	lesson, err := h.store.UpdateLesson(r.Context(), id, patch)
	if err != nil {
		writeStoreError(w, err, "materi")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"lesson": lesson})
}

// AutosaveLesson allows frequent partial draft saves. It never changes status
// and refuses to touch already-published lessons.
// PATCH /api/admin/lessons/{id}/autosave
func (h *CurriculumHandler) AutosaveLesson(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}
	var body lessonUpdateRequest
	if err := decodeJSONLimit(w, r, &body, maxLessonBodyBytes); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	if body.Status != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Auto-save tidak dapat mengubah status materi.")
		return
	}

	current, err := h.store.GetLesson(r.Context(), id)
	if err != nil {
		writeStoreError(w, err, "materi")
		return
	}
	if current.Status != "draft" {
		httpx.WriteError(w, http.StatusConflict, "Auto-save hanya tersedia untuk materi berstatus draft.")
		return
	}

	patch, message, ok := buildLessonPatch(body, current)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, message)
		return
	}

	lesson, err := h.store.UpdateLesson(r.Context(), id, patch)
	if err != nil {
		writeStoreError(w, err, "materi")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"lesson": lesson})
}

func buildLessonPatch(body lessonUpdateRequest, current models.Lesson) (store.LessonPatch, string, bool) {
	patch := store.LessonPatch{}
	changed := false
	title := current.Title
	contentHTML := current.ContentHTML
	problemHTML := current.ProblemHTML

	if body.Title != nil {
		title = strings.TrimSpace(*body.Title)
		if title == "" || utf8.RuneCountInString(title) > 200 {
			return patch, "Judul materi wajib diisi dan maksimal 200 karakter.", false
		}
		patch.Title = &title
		changed = true
	}

	status := current.Status
	if body.Status != nil {
		candidate := strings.TrimSpace(*body.Status)
		if !isLessonStatus(candidate) {
			return patch, "Status harus 'draft' atau 'published'.", false
		}
		status = candidate
		patch.Status = &candidate
		changed = true
	}

	if body.ContentJSON != nil {
		value, ok := jsonObject(body.ContentJSON)
		if !ok {
			return patch, "content_json harus berupa objek JSON.", false
		}
		patch.ContentJSON = value
		changed = true
	}
	if body.ProblemJSON != nil {
		value, ok := jsonObject(body.ProblemJSON)
		if !ok {
			return patch, "problem_json harus berupa objek JSON.", false
		}
		patch.ProblemJSON = value
		changed = true
	}
	if body.ExplanationJSON != nil {
		value, ok := jsonObject(body.ExplanationJSON)
		if !ok {
			return patch, "explanation_json harus berupa objek JSON.", false
		}
		patch.ExplanationJSON = value
		changed = true
	}

	if body.ContentHTML != nil {
		contentHTML = body.ContentHTML
		patch.ContentHTML = body.ContentHTML
		changed = true
	}
	if body.ProblemHTML != nil {
		problemHTML = body.ProblemHTML
		patch.ProblemHTML = body.ProblemHTML
		changed = true
	}
	if body.ExplanationHTML != nil {
		patch.ExplanationHTML = body.ExplanationHTML
		changed = true
	}

	answerKey := current.AnswerKey
	if body.AnswerKey != nil {
		normalized, ok := normalizeAnswerKeyText(*body.AnswerKey)
		if !ok {
			return patch, "Kunci jawaban maksimal 100 karakter.", false
		}
		answerKey = normalized
		patch.AnswerKey = &normalized
		changed = true
	}

	if body.Hints != nil {
		hints, message, ok := normalizedHintsValue(*body.Hints)
		if !ok {
			return patch, message, false
		}
		patch.Hints = &hints
		changed = true
	}

	if !changed {
		return patch, "Tidak ada data yang diperbarui.", false
	}

	if status == "published" {
		if message := validatePublishedLesson(title, contentHTML, problemHTML, answerKey); message != "" {
			return patch, message, false
		}
	}
	return patch, "", true
}

// validatePublishedLesson enforces the Materi Rangkuman publishing rules. A
// lesson may omit Soal/Kunci together (summary), but never only one of them.
func validatePublishedLesson(title string, contentHTML, problemHTML *string, answerKey string) string {
	if strings.TrimSpace(title) == "" {
		return "Judul materi wajib diisi."
	}
	if contentHTML == nil || !richtext.HasContent(*contentHTML) {
		return "Penjelasan materi wajib diisi sebelum materi dipublikasikan."
	}
	problemFilled := problemHTML != nil && richtext.HasContent(*problemHTML)
	keyFilled := strings.TrimSpace(answerKey) != ""
	if problemFilled && !keyFilled {
		return "Kunci jawaban wajib diisi jika soal latihan diisi."
	}
	if !problemFilled && keyFilled {
		return "Soal latihan wajib diisi jika kunci jawaban diisi."
	}
	return ""
}

func (h *CurriculumHandler) DeleteLesson(w http.ResponseWriter, r *http.Request) {
	id, ok := curriculumParamID(w, r, "id", "materi")
	if !ok {
		return
	}
	if err := h.store.DeleteLesson(r.Context(), id); err != nil {
		writeStoreError(w, err, "materi")
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

func (h *CurriculumHandler) ReorderLessons(w http.ResponseWriter, r *http.Request) {
	var body reorderRequest
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}
	subcategoryID := strings.TrimSpace(body.SubcategoryID)
	if !isUUID(subcategoryID) {
		httpx.WriteError(w, http.StatusBadRequest, "subcategory_id tidak valid.")
		return
	}
	ids, ok := reorderIDs(w, body.IDs)
	if !ok {
		return
	}
	if err := h.store.ReorderLessons(r.Context(), subcategoryID, ids); err != nil {
		writeReorderError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil)
}

// -----------------------------------------------------------------------------
// Cross-school duplication
// -----------------------------------------------------------------------------

type duplicateRequest struct {
	SourceType     string `json:"source_type"`
	SourceID       string `json:"source_id"`
	TargetParentID string `json:"target_parent_id"`
}

// DuplicateContent deep-copies a category, subcategory, or lesson into another
// school/category/subcategory.
// POST /api/admin/duplicate
func (h *CurriculumHandler) DuplicateContent(w http.ResponseWriter, r *http.Request) {
	var body duplicateRequest
	if err := decodeJSONLimit(w, r, &body, maxLessonBodyBytes); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	sourceType := strings.TrimSpace(body.SourceType)
	switch sourceType {
	case "category", "subcategory", "lesson":
	default:
		httpx.WriteError(w, http.StatusBadRequest, "source_type harus 'category', 'subcategory', atau 'lesson'.")
		return
	}
	sourceID := strings.TrimSpace(body.SourceID)
	targetParentID := strings.TrimSpace(body.TargetParentID)
	if !isUUID(sourceID) {
		httpx.WriteError(w, http.StatusBadRequest, "source_id tidak valid.")
		return
	}
	if !isUUID(targetParentID) {
		httpx.WriteError(w, http.StatusBadRequest, "target_parent_id tidak valid.")
		return
	}

	result, err := h.store.Duplicate(r.Context(), sourceType, sourceID, targetParentID)
	if err != nil {
		if errors.Is(err, store.ErrTargetNotFound) {
			httpx.WriteError(w, http.StatusBadRequest, "Folder tujuan tidak ditemukan.")
			return
		}
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusNotFound, "Konten sumber tidak ditemukan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal menduplikasi konten.")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, result)
}

// -----------------------------------------------------------------------------
// Shared helpers
// -----------------------------------------------------------------------------

type reorderRequest struct {
	IDs           []string `json:"ids"`
	SchoolID      string   `json:"school_id"`
	CategoryID    string   `json:"category_id"`
	SubcategoryID string   `json:"subcategory_id"`
}

func (h *CurriculumHandler) requireSchool(w http.ResponseWriter, r *http.Request, schoolID string) bool {
	exists, err := h.store.SchoolExists(r.Context(), schoolID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memeriksa sekolah.")
		return false
	}
	if !exists {
		httpx.WriteError(w, http.StatusBadRequest, "Sekolah tidak ditemukan.")
		return false
	}
	return true
}

func curriculumParamID(w http.ResponseWriter, r *http.Request, param, label string) (string, bool) {
	id := chi.URLParam(r, param)
	if !isUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "ID "+label+" tidak valid.")
		return "", false
	}
	return id, true
}

func writeStoreError(w http.ResponseWriter, err error, label string) {
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.WriteError(w, http.StatusNotFound, label+" tidak ditemukan.")
		return
	}
	httpx.WriteError(w, http.StatusInternalServerError, "Gagal memproses "+label+".")
}

func writeReorderError(w http.ResponseWriter, err error) {
	if errors.Is(err, store.ErrReorderNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "Sebagian item tidak ditemukan pada folder tersebut.")
		return
	}
	httpx.WriteError(w, http.StatusInternalServerError, "Gagal menyimpan urutan.")
}

func reorderIDs(w http.ResponseWriter, raw []string) ([]string, bool) {
	if len(raw) == 0 {
		httpx.WriteError(w, http.StatusBadRequest, "ids wajib diisi.")
		return nil, false
	}
	seen := make(map[string]struct{}, len(raw))
	ids := make([]string, 0, len(raw))
	for _, value := range raw {
		id := strings.TrimSpace(value)
		if !isUUID(id) {
			httpx.WriteError(w, http.StatusBadRequest, "Setiap id harus UUID yang valid.")
			return nil, false
		}
		if _, duplicate := seen[id]; duplicate {
			httpx.WriteError(w, http.StatusBadRequest, "ids tidak boleh berisi duplikat.")
			return nil, false
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	return ids, true
}

func decodeJSONLimit(w http.ResponseWriter, r *http.Request, dst any, limit int64) error {
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	return json.NewDecoder(r.Body).Decode(dst)
}

func validateFolderTitle(value string, max int) (string, bool) {
	title := strings.TrimSpace(value)
	if title == "" || utf8.RuneCountInString(title) > max {
		return "", false
	}
	return title, true
}

func trimOptional(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func isLessonStatus(status string) bool {
	return status == "draft" || status == "published"
}

// normalizeAnswerKeyText removes every whitespace rune and uppercases the key
// ("ya benar" -> "YABENAR"). Rejects keys longer than the VARCHAR(100) column.
func normalizeAnswerKeyText(raw string) (string, bool) {
	key := strings.ToUpper(strings.Join(strings.Fields(raw), ""))
	if utf8.RuneCountInString(key) > 100 {
		return "", false
	}
	return key, true
}

func normalizeAnswerKeyValue(w http.ResponseWriter, raw string) (string, bool) {
	key, ok := normalizeAnswerKeyText(raw)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Kunci jawaban maksimal 100 karakter.")
		return "", false
	}
	return key, true
}

// jsonObject accepts an absent/null value as {} and rejects non-object JSON.
func jsonObject(raw json.RawMessage) (json.RawMessage, bool) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return json.RawMessage("{}"), true
	}
	if trimmed[0] != '{' || !json.Valid(trimmed) {
		return nil, false
	}
	return json.RawMessage(trimmed), true
}

func normalizedHints(w http.ResponseWriter, hints []string) ([]string, bool) {
	normalized, message, ok := normalizedHintsValue(hints)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, message)
		return nil, false
	}
	return normalized, true
}

func normalizedHintsValue(hints []string) ([]string, string, bool) {
	if len(hints) > maxHintsPerLesson {
		return nil, fmt.Sprintf("Maksimal %d petunjuk per materi.", maxHintsPerLesson), false
	}
	normalized := make([]string, 0, len(hints))
	for i, hint := range hints {
		text := strings.TrimSpace(hint)
		if !richtext.HasContent(text) {
			continue
		}
		if utf8.RuneCountInString(text) > maxHintHTMLRunes {
			return nil, fmt.Sprintf(
				"Konten HTML petunjuk ke-%d terlalu besar (maksimal %d karakter).",
				i+1,
				maxHintHTMLRunes,
			), false
		}
		if richtext.PlainTextRuneCount(text) > maxHintTextRunes {
			return nil, fmt.Sprintf(
				"Petunjuk ke-%d maksimal %d karakter teks (tidak termasuk markup HTML).",
				i+1,
				maxHintTextRunes,
			), false
		}
		normalized = append(normalized, text)
	}
	return normalized, "", true
}
