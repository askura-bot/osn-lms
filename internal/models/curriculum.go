package models

import (
	"encoding/json"
	"time"
)

// AdminSchool is the full school record used by admin CRUD endpoints. The
// public onboarding dropdown keeps the narrow School model instead.
type AdminSchool struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Description *string `json:"description"`
	IsActive    bool    `json:"is_active"`
	OrderIndex  int     `json:"order_index"`
}

// Category is a level-2 folder (bidang utama) inside a school.
type Category struct {
	ID         string `json:"id"`
	SchoolID   string `json:"school_id"`
	Title      string `json:"title"`
	OrderIndex int    `json:"order_index"`
}

// Subcategory is a level-3 folder (sub-bidang) inside a category.
type Subcategory struct {
	ID         string `json:"id"`
	CategoryID string `json:"category_id"`
	Title      string `json:"title"`
	OrderIndex int    `json:"order_index"`
}

// LessonHint is one sequential hint belonging to a lesson.
type LessonHint struct {
	ID        string `json:"id"`
	HintOrder int    `json:"hint_order"`
	HintText  string `json:"hint_text"`
}

// Lesson is the full admin representation of a level-4 lesson: Tiptap JSON,
// static KaTeX HTML, answer key, explanation, and sequential hints.
type Lesson struct {
	ID              string          `json:"id"`
	SubcategoryID   string          `json:"subcategory_id"`
	Title           string          `json:"title"`
	Status          string          `json:"status"`
	OrderIndex      int             `json:"order_index"`
	ContentJSON     json.RawMessage `json:"content_json"`
	ContentHTML     *string         `json:"content_html"`
	ProblemJSON     json.RawMessage `json:"problem_json"`
	ProblemHTML     *string         `json:"problem_html"`
	AnswerKey       string          `json:"answer_key"`
	ExplanationJSON json.RawMessage `json:"explanation_json"`
	ExplanationHTML *string         `json:"explanation_html"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
	Hints           []LessonHint    `json:"hints"`
}

// LessonSummary is the lightweight row used by the admin lesson list so the
// editor sidebar does not transfer full HTML/JSON documents.
type LessonSummary struct {
	ID            string    `json:"id"`
	SubcategoryID string    `json:"subcategory_id"`
	Title         string    `json:"title"`
	Status        string    `json:"status"`
	OrderIndex    int       `json:"order_index"`
	HintCount     int       `json:"hint_count"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TreeLesson is the minimal student-facing node: no HTML or JSON payloads.
type TreeLesson struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	OrderIndex int    `json:"order_index"`
	IsSolved   bool   `json:"is_solved"`
	IsSummary  bool   `json:"is_summary"`
	PointValue *int   `json:"point_value"`
}

// TreeSubcategory is a subcategory node of the student navigation tree.
type TreeSubcategory struct {
	ID         string       `json:"id"`
	Title      string       `json:"title"`
	OrderIndex int          `json:"order_index"`
	Lessons    []TreeLesson `json:"lessons"`
}

// TreeCategory is a category node of the student navigation tree.
type TreeCategory struct {
	ID            string            `json:"id"`
	Title         string            `json:"title"`
	OrderIndex    int               `json:"order_index"`
	Subcategories []TreeSubcategory `json:"subcategories"`
}
