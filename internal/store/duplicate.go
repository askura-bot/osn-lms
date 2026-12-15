package store

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// DuplicateCounts reports how many rows were created by a cross-school copy.
type DuplicateCounts struct {
	Categories    int `json:"categories"`
	Subcategories int `json:"subcategories"`
	Lessons       int `json:"lessons"`
	Hints         int `json:"hints"`
}

// DuplicateResult is returned to the admin after a successful deep copy.
type DuplicateResult struct {
	SourceType string          `json:"source_type"`
	NewID      string          `json:"new_id"`
	Copied     DuplicateCounts `json:"copied"`
}

// Duplicate deep-copies a category, subcategory, or lesson (including every
// descendant and hint) into another school/category/subcategory. The whole copy
// runs in one transaction and never mutates the source rows.
func (s *CurriculumStore) Duplicate(ctx context.Context, sourceType, sourceID, targetParentID string) (DuplicateResult, error) {
	result := DuplicateResult{SourceType: sourceType}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return result, fmt.Errorf("begin duplicate tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	switch sourceType {
	case "category":
		err = s.duplicateCategory(ctx, tx, sourceID, targetParentID, &result)
	case "subcategory":
		err = s.duplicateSubcategory(ctx, tx, sourceID, targetParentID, &result)
	case "lesson":
		err = s.duplicateLesson(ctx, tx, sourceID, targetParentID, &result)
	default:
		err = fmt.Errorf("unsupported source type %q", sourceType)
	}
	if err != nil {
		return DuplicateResult{SourceType: sourceType}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return DuplicateResult{SourceType: sourceType}, fmt.Errorf("commit duplicate tx: %w", err)
	}
	return result, nil
}

func (s *CurriculumStore) duplicateCategory(ctx context.Context, tx pgx.Tx, sourceID, targetSchoolID string, result *DuplicateResult) error {
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM schools WHERE id = $1)`, targetSchoolID).Scan(&exists); err != nil {
		return fmt.Errorf("check target school: %w", err)
	}
	if !exists {
		return ErrTargetNotFound
	}

	var title string
	var orderIndex int
	if err := tx.QueryRow(ctx, `SELECT title, order_index FROM categories WHERE id = $1`, sourceID).Scan(&title, &orderIndex); err != nil {
		return err
	}

	var newCategoryID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO categories (school_id, title, order_index)
		VALUES ($1, $2, $3)
		RETURNING id::text`, targetSchoolID, title, orderIndex).Scan(&newCategoryID); err != nil {
		return fmt.Errorf("copy category: %w", err)
	}
	result.NewID = newCategoryID
	result.Copied.Categories = 1

	subcategoryIDs, err := collectIDs(ctx, tx, `SELECT id::text FROM subcategories WHERE category_id = $1 ORDER BY order_index ASC, title ASC`, sourceID)
	if err != nil {
		return err
	}
	for _, subcategoryID := range subcategoryIDs {
		newSubcategoryID, err := copySubcategoryRow(ctx, tx, subcategoryID, newCategoryID)
		if err != nil {
			return err
		}
		result.Copied.Subcategories++
		if err := copyLessonsOf(ctx, tx, subcategoryID, newSubcategoryID, &result.Copied); err != nil {
			return err
		}
	}
	return nil
}

func (s *CurriculumStore) duplicateSubcategory(ctx context.Context, tx pgx.Tx, sourceID, targetCategoryID string, result *DuplicateResult) error {
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM categories WHERE id = $1)`, targetCategoryID).Scan(&exists); err != nil {
		return fmt.Errorf("check target category: %w", err)
	}
	if !exists {
		return ErrTargetNotFound
	}

	var title string
	var orderIndex int
	if err := tx.QueryRow(ctx, `SELECT title, order_index FROM subcategories WHERE id = $1`, sourceID).Scan(&title, &orderIndex); err != nil {
		return err
	}

	var newSubcategoryID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO subcategories (category_id, title, order_index)
		VALUES ($1, $2, $3)
		RETURNING id::text`, targetCategoryID, title, orderIndex).Scan(&newSubcategoryID); err != nil {
		return fmt.Errorf("copy subcategory: %w", err)
	}
	result.NewID = newSubcategoryID
	result.Copied.Subcategories = 1

	return copyLessonsOf(ctx, tx, sourceID, newSubcategoryID, &result.Copied)
}

func (s *CurriculumStore) duplicateLesson(ctx context.Context, tx pgx.Tx, sourceID, targetSubcategoryID string, result *DuplicateResult) error {
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM subcategories WHERE id = $1)`, targetSubcategoryID).Scan(&exists); err != nil {
		return fmt.Errorf("check target subcategory: %w", err)
	}
	if !exists {
		return ErrTargetNotFound
	}

	newLessonID, hints, err := copyLessonRow(ctx, tx, sourceID, targetSubcategoryID)
	if err != nil {
		return err
	}
	result.NewID = newLessonID
	result.Copied.Lessons = 1
	result.Copied.Hints = hints
	return nil
}

// copyLessonsOf copies every lesson (and its hints) inside one source
// subcategory into the target subcategory.
func copyLessonsOf(ctx context.Context, tx pgx.Tx, sourceSubcategoryID, targetSubcategoryID string, counts *DuplicateCounts) error {
	lessonIDs, err := collectIDs(ctx, tx, `
		SELECT id::text FROM lessons
		WHERE subcategory_id = $1
		ORDER BY order_index ASC, title ASC`, sourceSubcategoryID)
	if err != nil {
		return err
	}

	for _, lessonID := range lessonIDs {
		_, hints, err := copyLessonRow(ctx, tx, lessonID, targetSubcategoryID)
		if err != nil {
			return err
		}
		counts.Lessons++
		counts.Hints += hints
	}
	return nil
}

// copySubcategoryRow duplicates one subcategory folder row (no children).
func copySubcategoryRow(ctx context.Context, tx pgx.Tx, sourceID, targetCategoryID string) (string, error) {
	var newID string
	err := tx.QueryRow(ctx, `
		INSERT INTO subcategories (category_id, title, order_index)
		SELECT $1, title, order_index
		FROM subcategories WHERE id = $2
		RETURNING id::text`, targetCategoryID, sourceID).Scan(&newID)
	if err != nil {
		return "", fmt.Errorf("copy subcategory: %w", err)
	}
	return newID, nil
}

// copyLessonRow duplicates the full lesson document (JSONB, HTML, answer key,
// explanation) and then its hints, preserving hint_order.
func copyLessonRow(ctx context.Context, tx pgx.Tx, sourceID, targetSubcategoryID string) (string, int, error) {
	var newID string
	err := tx.QueryRow(ctx, `
		INSERT INTO lessons (
			subcategory_id, title, status, order_index,
			content_json, content_html, problem_json, problem_html,
			answer_key, explanation_json, explanation_html
		)
		SELECT $1, title, status, order_index,
		       content_json, content_html, problem_json, problem_html,
		       answer_key, explanation_json, explanation_html
		FROM lessons WHERE id = $2
		RETURNING id::text`, targetSubcategoryID, sourceID).Scan(&newID)
	if err != nil {
		return "", 0, fmt.Errorf("copy lesson: %w", err)
	}

	tag, err := tx.Exec(ctx, `
		INSERT INTO lesson_hints (lesson_id, hint_order, hint_text)
		SELECT $1, hint_order, hint_text
		FROM lesson_hints WHERE lesson_id = $2`, newID, sourceID)
	if err != nil {
		return "", 0, fmt.Errorf("copy hints: %w", err)
	}
	return newID, int(tag.RowsAffected()), nil
}

func collectIDs(ctx context.Context, tx pgx.Tx, query string, args ...any) ([]string, error) {
	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("collect ids: %w", err)
	}
	defer rows.Close()

	ids := make([]string, 0, 16)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("scan id: %w", err)
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
