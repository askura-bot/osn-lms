package store

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"osn-lms/internal/models"
	"osn-lms/internal/richtext"
)

// SubmitCooldown is the anti-spam delay after a wrong answer.
const SubmitCooldown = 5 * time.Second

var (
	// ErrLessonUnavailable hides draft lessons and lessons from other schools.
	ErrLessonUnavailable = errors.New("lesson unavailable")
	// ErrAlreadySolved prevents awarding points twice.
	ErrAlreadySolved = errors.New("lesson already solved")
	// ErrHintsExhausted means every sequential hint has been opened.
	ErrHintsExhausted = errors.New("all hints already opened")
	// ErrLessonSummary means the lesson has no Soal/Kunci and cannot accept
	// answers or hints.
	ErrLessonSummary = errors.New("lesson is a summary")
	// ErrLessonNotSummary means auto-completion was requested for a question lesson.
	ErrLessonNotSummary = errors.New("lesson is not a summary")
)

// CooldownError reports the remaining anti-spam wait after a wrong answer.
type CooldownError struct {
	Seconds int
}

func (e *CooldownError) Error() string {
	return fmt.Sprintf("cooldown active: %d seconds remaining", e.Seconds)
}

// LearningStore implements the student lesson interaction engine.
type LearningStore struct {
	pool *pgxpool.Pool
}

func NewLearningStore(pool *pgxpool.Pool) *LearningStore {
	return &LearningStore{pool: pool}
}

// NormalizeAnswer strips every whitespace rune and uppercases the answer, per
// the OSN short-answer format (e.g. " 4 2 a " -> "42A").
func NormalizeAnswer(raw string) string {
	return strings.ToUpper(strings.Join(strings.Fields(raw), ""))
}

type lessonAccess struct {
	TotalHints      int
	AnswerKey       string
	ProblemHTML     *string
	ExplanationHTML *string
	IsSummary       bool
}

// fetchAccess verifies the lesson is published and belongs to the student's
// school. Draft and cross-school lessons are indistinguishable (404).
func (s *LearningStore) fetchAccess(ctx context.Context, lessonID, schoolID string) (lessonAccess, error) {
	var access lessonAccess
	err := s.pool.QueryRow(ctx, `
		SELECT (SELECT COUNT(*) FROM lesson_hints h WHERE h.lesson_id = l.id)::int,
		       l.answer_key, l.problem_html, l.explanation_html
		FROM lessons l
		JOIN subcategories sc ON sc.id = l.subcategory_id
		JOIN categories c ON c.id = sc.category_id
		WHERE l.id = $1 AND l.status = 'published' AND c.school_id = $2`,
		lessonID, schoolID).Scan(
		&access.TotalHints, &access.AnswerKey, &access.ProblemHTML, &access.ExplanationHTML,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return lessonAccess{}, ErrLessonUnavailable
		}
		return lessonAccess{}, fmt.Errorf("lesson access: %w", err)
	}
	access.IsSummary = richtext.IsSummaryLesson(access.ProblemHTML, access.AnswerKey)
	return access, nil
}

// GetLesson returns the lesson payload, leaking answer_key/explanation only
// once the student has solved it.
func (s *LearningStore) GetLesson(ctx context.Context, lessonID, userID, schoolID string) (models.StudentLesson, error) {
	var (
		out          models.StudentLesson
		answerKey    string
		explanation  *string
		pointsEarned *int
		lastWrong    *time.Time
	)
	err := s.pool.QueryRow(ctx, `
		SELECT l.id::text, l.title, l.content_html, l.problem_html,
		       l.answer_key, l.explanation_html,
		       (SELECT COUNT(*) FROM lesson_hints h WHERE h.lesson_id = l.id)::int,
		       COALESCE(sp.hints_opened, 0),
		       COALESCE(sp.is_solved, FALSE),
		       sp.points_earned, sp.last_wrong_attempt_at
		FROM lessons l
		JOIN subcategories sc ON sc.id = l.subcategory_id
		JOIN categories c ON c.id = sc.category_id
		LEFT JOIN student_progress sp ON sp.lesson_id = l.id AND sp.user_id = $2
		WHERE l.id = $1 AND l.status = 'published' AND c.school_id = $3`,
		lessonID, userID, schoolID).Scan(
		&out.ID, &out.Title, &out.ContentHTML, &out.ProblemHTML,
		&answerKey, &explanation,
		&out.TotalHints, &out.HintsOpened, &out.IsSolved,
		&pointsEarned, &lastWrong,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return models.StudentLesson{}, ErrLessonUnavailable
		}
		return models.StudentLesson{}, fmt.Errorf("get student lesson: %w", err)
	}

	out.IsSummary = richtext.IsSummaryLesson(out.ProblemHTML, answerKey)
	if out.IsSummary {
		one := 1
		out.PointValue = &one
	}

	hintLimit := out.HintsOpened
	if out.IsSolved {
		// A solved student has already unlocked the answer and explanation;
		// reveal every hint HTML as well.
		hintLimit = out.TotalHints
		out.HintsOpened = out.TotalHints
	}

	out.OpenedHints = make([]models.OpenedHint, 0, hintLimit)
	if hintLimit > 0 {
		rows, err := s.pool.Query(ctx, `
			SELECT hint_order, hint_text
			FROM lesson_hints
			WHERE lesson_id = $1 AND hint_order <= $2
			ORDER BY hint_order ASC`, lessonID, hintLimit)
		if err != nil {
			return models.StudentLesson{}, fmt.Errorf("list opened hints: %w", err)
		}
		defer rows.Close()
		for rows.Next() {
			var hint models.OpenedHint
			if err := rows.Scan(&hint.HintOrder, &hint.HintText); err != nil {
				return models.StudentLesson{}, fmt.Errorf("scan opened hint: %w", err)
			}
			out.OpenedHints = append(out.OpenedHints, hint)
		}
		if err := rows.Err(); err != nil {
			return models.StudentLesson{}, fmt.Errorf("iterate opened hints: %w", err)
		}
	}

	prev, next, err := s.neighbours(ctx, schoolID, lessonID)
	if err != nil {
		return models.StudentLesson{}, err
	}
	out.PrevLessonID = prev
	out.NextLessonID = next

	out.CooldownSeconds = cooldownRemaining(lastWrong)
	if out.IsSolved {
		out.CooldownSeconds = 0
		out.PointsEarned = pointsEarned
		out.AnswerKey = &answerKey
		out.ExplanationHTML = explanation
	}
	return out, nil
}

// neighbours finds the previous/next published lesson in the school's full
// curriculum order (category -> subcategory -> lesson).
func (s *LearningStore) neighbours(ctx context.Context, schoolID, lessonID string) (*string, *string, error) {
	var prev, next *string
	err := s.pool.QueryRow(ctx, `
		WITH ordered AS (
			SELECT l.id::text AS id,
			       lag(l.id::text) OVER (
			           ORDER BY c.order_index ASC, c.title ASC,
			                    sc.order_index ASC, sc.title ASC,
			                    l.order_index ASC, l.title ASC
			       ) AS prev_id,
			       lead(l.id::text) OVER (
			           ORDER BY c.order_index ASC, c.title ASC,
			                    sc.order_index ASC, sc.title ASC,
			                    l.order_index ASC, l.title ASC
			       ) AS next_id
			FROM lessons l
			JOIN subcategories sc ON sc.id = l.subcategory_id
			JOIN categories c ON c.id = sc.category_id
			WHERE c.school_id = $1 AND l.status = 'published'
		)
		SELECT prev_id, next_id FROM ordered WHERE id = $2`, schoolID, lessonID).Scan(&prev, &next)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, ErrLessonUnavailable
		}
		return nil, nil, fmt.Errorf("lesson neighbours: %w", err)
	}
	return prev, next, nil
}

// UnlockHint atomically opens hint N+1 (never skipping), persisting the count.
func (s *LearningStore) UnlockHint(ctx context.Context, lessonID, userID, schoolID string) (models.HintUnlock, error) {
	access, err := s.fetchAccess(ctx, lessonID, schoolID)
	if err != nil {
		return models.HintUnlock{}, err
	}
	if access.IsSummary {
		return models.HintUnlock{}, ErrLessonSummary
	}
	if access.TotalHints == 0 {
		return models.HintUnlock{}, ErrHintsExhausted
	}

	var opened int
	err = s.pool.QueryRow(ctx, `
		INSERT INTO student_progress (user_id, lesson_id, hints_opened)
		VALUES ($1, $2, 1)
		ON CONFLICT (user_id, lesson_id) DO UPDATE
		SET hints_opened = student_progress.hints_opened + 1
		WHERE student_progress.hints_opened < $3
		RETURNING hints_opened`, userID, lessonID, access.TotalHints).Scan(&opened)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return models.HintUnlock{}, ErrHintsExhausted
		}
		return models.HintUnlock{}, fmt.Errorf("unlock hint: %w", err)
	}

	var hintText string
	if err := s.pool.QueryRow(ctx, `
		SELECT hint_text FROM lesson_hints
		WHERE lesson_id = $1 AND hint_order = $2`, lessonID, opened).Scan(&hintText); err != nil {
		return models.HintUnlock{}, fmt.Errorf("load unlocked hint: %w", err)
	}

	return models.HintUnlock{
		HintOrder:   opened,
		HintText:    hintText,
		HintsOpened: opened,
		TotalHints:  access.TotalHints,
	}, nil
}

// SubmitAnswer checks the normalized answer, enforcing cooldown and the
// no-double-points rule. The correct path snapshots points in one statement so
// concurrent solves cannot award twice.
func (s *LearningStore) SubmitAnswer(ctx context.Context, lessonID, userID, schoolID, normalizedAnswer string) (models.SubmitResult, error) {
	access, err := s.fetchAccess(ctx, lessonID, schoolID)
	if err != nil {
		return models.SubmitResult{}, err
	}
	if access.IsSummary {
		return models.SubmitResult{}, ErrLessonSummary
	}

	var (
		hintsOpened int
		isSolved    bool
		lastWrong   *time.Time
	)
	err = s.pool.QueryRow(ctx, `
		SELECT hints_opened, is_solved, last_wrong_attempt_at
		FROM student_progress
		WHERE user_id = $1 AND lesson_id = $2`, userID, lessonID).Scan(&hintsOpened, &isSolved, &lastWrong)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return models.SubmitResult{}, fmt.Errorf("load progress: %w", err)
	}
	if isSolved {
		return models.SubmitResult{}, ErrAlreadySolved
	}
	if seconds := cooldownRemaining(lastWrong); seconds > 0 {
		return models.SubmitResult{}, &CooldownError{Seconds: seconds}
	}

	if NormalizeAnswer(access.AnswerKey) != normalizedAnswer {
		var attemptCount int
		err = s.pool.QueryRow(ctx, `
			INSERT INTO student_progress (user_id, lesson_id, attempt_count, last_wrong_attempt_at)
			VALUES ($1, $2, 1, NOW())
			ON CONFLICT (user_id, lesson_id) DO UPDATE
			SET attempt_count = student_progress.attempt_count + 1,
			    last_wrong_attempt_at = NOW()
			WHERE student_progress.is_solved = FALSE
			  AND (student_progress.last_wrong_attempt_at IS NULL
			       OR student_progress.last_wrong_attempt_at <= NOW() - $3::interval)
			RETURNING attempt_count`, userID, lessonID, "5 seconds").Scan(&attemptCount)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				// A concurrent request solved it or consumed the cooldown window.
				if raceErr := s.resolveSubmitRace(ctx, lessonID, userID); raceErr != nil {
					return models.SubmitResult{}, raceErr
				}
			} else {
				return models.SubmitResult{}, fmt.Errorf("record wrong attempt: %w", err)
			}
		}
		return models.SubmitResult{
			IsCorrect:       false,
			IsSolved:        false,
			CooldownSeconds: int(SubmitCooldown / time.Second),
		}, nil
	}

	var points int
	err = s.pool.QueryRow(ctx, `
		WITH solved AS (
			INSERT INTO student_progress (user_id, lesson_id, is_solved, points_earned, solved_at)
			VALUES ($1, $2, TRUE, GREATEST(1, 1 + $3), NOW())
			ON CONFLICT (user_id, lesson_id) DO UPDATE
			SET is_solved = TRUE,
			    points_earned = GREATEST(1, (1 + $3) - student_progress.hints_opened),
			    solved_at = NOW()
			WHERE student_progress.is_solved = FALSE
			RETURNING points_earned
		)
		UPDATE users u
		SET total_points = u.total_points + solved.points_earned
		FROM solved
		WHERE u.id = $1
		RETURNING solved.points_earned`, userID, lessonID, access.TotalHints).Scan(&points)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return models.SubmitResult{}, ErrAlreadySolved
		}
		return models.SubmitResult{}, fmt.Errorf("mark lesson solved: %w", err)
	}

	answerKey := access.AnswerKey
	return models.SubmitResult{
		IsCorrect:       true,
		IsSolved:        true,
		PointsEarned:    &points,
		CooldownSeconds: 0,
		AnswerKey:       &answerKey,
		ExplanationHTML: access.ExplanationHTML,
	}, nil
}

// CompleteSummary marks a Materi Rangkuman solved and awards exactly 1 point
// on the first completion. The unique progress row makes refresh and
// concurrency idempotent; an existing solved snapshot is never overwritten.
func (s *LearningStore) CompleteSummary(ctx context.Context, lessonID, userID, schoolID string) (models.SummaryCompletion, error) {
	access, err := s.fetchAccess(ctx, lessonID, schoolID)
	if err != nil {
		return models.SummaryCompletion{}, err
	}
	if !access.IsSummary {
		return models.SummaryCompletion{}, ErrLessonNotSummary
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.SummaryCompletion{}, fmt.Errorf("begin summary completion: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var points int
	awarded := false
	err = tx.QueryRow(ctx, `
		INSERT INTO student_progress (user_id, lesson_id, is_solved, points_earned, solved_at)
		VALUES ($1, $2, TRUE, 1, NOW())
		ON CONFLICT (user_id, lesson_id) DO UPDATE
		SET is_solved = TRUE,
		    points_earned = 1,
		    solved_at = NOW()
		WHERE student_progress.is_solved = FALSE
		RETURNING points_earned`, userID, lessonID).Scan(&points)
	if err == nil {
		awarded = true
	} else if errors.Is(err, pgx.ErrNoRows) {
		if err := tx.QueryRow(ctx, `
			SELECT COALESCE(points_earned, 0)
			FROM student_progress
			WHERE user_id = $1 AND lesson_id = $2`, userID, lessonID).Scan(&points); err != nil {
			return models.SummaryCompletion{}, fmt.Errorf("load existing summary progress: %w", err)
		}
	} else {
		return models.SummaryCompletion{}, fmt.Errorf("complete summary lesson: %w", err)
	}

	var totalPoints int
	if awarded {
		err = tx.QueryRow(ctx, `
			UPDATE users
			SET total_points = total_points + 1
			WHERE id = $1
			RETURNING total_points`, userID).Scan(&totalPoints)
	} else {
		err = tx.QueryRow(ctx, `SELECT total_points FROM users WHERE id = $1`, userID).Scan(&totalPoints)
	}
	if err != nil {
		return models.SummaryCompletion{}, fmt.Errorf("load total points: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return models.SummaryCompletion{}, fmt.Errorf("commit summary completion: %w", err)
	}

	awardedPoints := 0
	if awarded {
		awardedPoints = 1
	}
	return models.SummaryCompletion{
		IsSolved:      true,
		IsSummary:     true,
		PointsEarned:  points,
		AwardedPoints: awardedPoints,
		TotalPoints:   totalPoints,
	}, nil
}

func (s *LearningStore) resolveSubmitRace(ctx context.Context, lessonID, userID string) error {
	var (
		isSolved  bool
		lastWrong *time.Time
	)
	err := s.pool.QueryRow(ctx, `
		SELECT is_solved, last_wrong_attempt_at
		FROM student_progress
		WHERE user_id = $1 AND lesson_id = $2`, userID, lessonID).Scan(&isSolved, &lastWrong)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return fmt.Errorf("resolve submit race: %w", err)
	}
	if isSolved {
		return ErrAlreadySolved
	}
	if seconds := cooldownRemaining(lastWrong); seconds > 0 {
		return &CooldownError{Seconds: seconds}
	}
	return nil
}

func cooldownRemaining(lastWrong *time.Time) int {
	if lastWrong == nil {
		return 0
	}
	remaining := SubmitCooldown - time.Since(*lastWrong)
	if remaining <= 0 {
		return 0
	}
	seconds := int(math.Ceil(remaining.Seconds()))
	if seconds < 1 {
		seconds = 1
	}
	return seconds
}
