package models

// OpenedHint is a hint the student has already unlocked. Only these are ever
// serialized to the student; locked hint text never leaves the server.
type OpenedHint struct {
	HintOrder int    `json:"hint_order"`
	HintText  string `json:"hint_text"`
}

// StudentLesson is the split-screen lesson payload. AnswerKey/ExplanationHTML
// are nil (and therefore omitted) until the lesson is solved.
type StudentLesson struct {
	ID              string       `json:"id"`
	Title           string       `json:"title"`
	ContentHTML     *string      `json:"content_html"`
	ProblemHTML     *string      `json:"problem_html"`
	TotalHints      int          `json:"total_hints"`
	HintsOpened     int          `json:"hints_opened"`
	OpenedHints     []OpenedHint `json:"opened_hints"`
	IsSolved        bool         `json:"is_solved"`
	IsSummary       bool         `json:"is_summary"`
	PointValue      *int         `json:"point_value"`
	PointsEarned    *int         `json:"points_earned"`
	CooldownSeconds int          `json:"cooldown_seconds"`
	PrevLessonID    *string      `json:"prev_lesson_id"`
	NextLessonID    *string      `json:"next_lesson_id"`
	AnswerKey       *string      `json:"answer_key,omitempty"`
	ExplanationHTML *string      `json:"explanation_html,omitempty"`
}

// HintUnlock is returned after opening the next sequential hint.
type HintUnlock struct {
	HintOrder   int    `json:"hint_order"`
	HintText    string `json:"hint_text"`
	HintsOpened int    `json:"hints_opened"`
	TotalHints  int    `json:"total_hints"`
}

// SummaryCompletion is the idempotent result of opening a Materi Rangkuman.
// AwardedPoints is 1 only for the call that first completed the lesson; later
// calls return the held score and the latest total.
type SummaryCompletion struct {
	IsSolved      bool `json:"is_solved"`
	IsSummary     bool `json:"is_summary"`
	PointsEarned  int  `json:"points_earned"`
	AwardedPoints int  `json:"awarded_points"`
	TotalPoints   int  `json:"total_points"`
}

// SubmitResult is the answer-check response. AnswerKey/ExplanationHTML are only
// set on a correct answer.
type SubmitResult struct {
	IsCorrect       bool    `json:"is_correct"`
	IsSolved        bool    `json:"is_solved"`
	PointsEarned    *int    `json:"points_earned"`
	CooldownSeconds int     `json:"cooldown_seconds"`
	AnswerKey       *string `json:"answer_key,omitempty"`
	ExplanationHTML *string `json:"explanation_html,omitempty"`
}
