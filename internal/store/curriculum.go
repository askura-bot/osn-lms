package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"osn-lms/internal/models"
	"osn-lms/internal/richtext"
)

var (
	// ErrTargetNotFound means the destination folder for a duplication does not exist.
	ErrTargetNotFound = errors.New("target folder not found")
	// ErrReorderNotFound means an id is missing or outside the requested scope.
	ErrReorderNotFound = errors.New("reorder item not found in scope")
	// ErrNothingToUpdate means an update carried no mutable fields.
	ErrNothingToUpdate = errors.New("nothing to update")
)

// CurriculumStore owns the four-level curriculum tree plus admin CRUD helpers.
type CurriculumStore struct {
	pool *pgxpool.Pool
}

func NewCurriculumStore(pool *pgxpool.Pool) *CurriculumStore {
	return &CurriculumStore{pool: pool}
}

const adminSchoolColumns = `id::text, name, description, is_active, order_index`

func scanAdminSchool(row pgx.Row) (models.AdminSchool, error) {
	var s models.AdminSchool
	err := row.Scan(&s.ID, &s.Name, &s.Description, &s.IsActive, &s.OrderIndex)
	return s, err
}

// ListSchools returns every school (active or not) in display order.
func (s *CurriculumStore) ListSchools(ctx context.Context) ([]models.AdminSchool, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+adminSchoolColumns+`
		FROM schools
		ORDER BY order_index ASC, name ASC`)
	if err != nil {
		return nil, fmt.Errorf("list schools: %w", err)
	}
	defer rows.Close()

	schools := make([]models.AdminSchool, 0, 16)
	for rows.Next() {
		school, err := scanAdminSchool(rows)
		if err != nil {
			return nil, fmt.Errorf("scan school: %w", err)
		}
		schools = append(schools, school)
	}
	return schools, rows.Err()
}

func (s *CurriculumStore) SchoolExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM schools WHERE id = $1)`, id).Scan(&exists)
	return exists, err
}

// CreateSchool appends a school to the end of the folder list.
func (s *CurriculumStore) CreateSchool(ctx context.Context, name string, description *string, isActive bool) (models.AdminSchool, error) {
	row := s.pool.QueryRow(ctx, `
		INSERT INTO schools (name, description, is_active, order_index)
		VALUES ($1, $2, $3, (SELECT COALESCE(MAX(order_index) + 1, 0) FROM schools))
		RETURNING `+adminSchoolColumns, name, description, isActive)
	return scanAdminSchool(row)
}

func (s *CurriculumStore) UpdateSchool(ctx context.Context, id, name string, description *string, isActive bool) (models.AdminSchool, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE schools
		SET name = $2, description = $3, is_active = $4
		WHERE id = $1
		RETURNING `+adminSchoolColumns, id, name, description, isActive)
	return scanAdminSchool(row)
}

func (s *CurriculumStore) DeleteSchool(ctx context.Context, id string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM schools WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete school: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (s *CurriculumStore) ReorderSchools(ctx context.Context, ids []string) error {
	return s.reorder(ctx, "schools", "", "", ids)
}

// -----------------------------------------------------------------------------
// Categories (level 2)
// -----------------------------------------------------------------------------

const categoryColumns = `id::text, school_id::text, title, order_index`

func scanCategory(row pgx.Row) (models.Category, error) {
	var c models.Category
	err := row.Scan(&c.ID, &c.SchoolID, &c.Title, &c.OrderIndex)
	return c, err
}

// ListCategories returns categories for one school, or every category when
// schoolID is empty.
func (s *CurriculumStore) ListCategories(ctx context.Context, schoolID string) ([]models.Category, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+categoryColumns+`
		FROM categories
		WHERE (NULLIF($1, '') IS NULL OR school_id = NULLIF($1, '')::uuid)
		ORDER BY order_index ASC, title ASC`, schoolID)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer rows.Close()

	categories := make([]models.Category, 0, 32)
	for rows.Next() {
		category, err := scanCategory(rows)
		if err != nil {
			return nil, fmt.Errorf("scan category: %w", err)
		}
		categories = append(categories, category)
	}
	return categories, rows.Err()
}

func (s *CurriculumStore) CategoryExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM categories WHERE id = $1)`, id).Scan(&exists)
	return exists, err
}

func (s *CurriculumStore) CreateCategory(ctx context.Context, schoolID, title string) (models.Category, error) {
	row := s.pool.QueryRow(ctx, `
		INSERT INTO categories (school_id, title, order_index)
		VALUES ($1, $2, (SELECT COALESCE(MAX(order_index) + 1, 0) FROM categories WHERE school_id = $1))
		RETURNING `+categoryColumns, schoolID, title)
	return scanCategory(row)
}

func (s *CurriculumStore) UpdateCategory(ctx context.Context, id, title string) (models.Category, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE categories SET title = $2
		WHERE id = $1
		RETURNING `+categoryColumns, id, title)
	return scanCategory(row)
}

func (s *CurriculumStore) DeleteCategory(ctx context.Context, id string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM categories WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (s *CurriculumStore) ReorderCategories(ctx context.Context, schoolID string, ids []string) error {
	return s.reorder(ctx, "categories", "school_id", schoolID, ids)
}

// -----------------------------------------------------------------------------
// Subcategories (level 3)
// -----------------------------------------------------------------------------

const subcategoryColumns = `id::text, category_id::text, title, order_index`

func scanSubcategory(row pgx.Row) (models.Subcategory, error) {
	var sc models.Subcategory
	err := row.Scan(&sc.ID, &sc.CategoryID, &sc.Title, &sc.OrderIndex)
	return sc, err
}

func (s *CurriculumStore) ListSubcategories(ctx context.Context, categoryID string) ([]models.Subcategory, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+subcategoryColumns+`
		FROM subcategories
		WHERE (NULLIF($1, '') IS NULL OR category_id = NULLIF($1, '')::uuid)
		ORDER BY order_index ASC, title ASC`, categoryID)
	if err != nil {
		return nil, fmt.Errorf("list subcategories: %w", err)
	}
	defer rows.Close()

	subcategories := make([]models.Subcategory, 0, 32)
	for rows.Next() {
		subcategory, err := scanSubcategory(rows)
		if err != nil {
			return nil, fmt.Errorf("scan subcategory: %w", err)
		}
		subcategories = append(subcategories, subcategory)
	}
	return subcategories, rows.Err()
}

func (s *CurriculumStore) SubcategoryExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM subcategories WHERE id = $1)`, id).Scan(&exists)
	return exists, err
}

func (s *CurriculumStore) CreateSubcategory(ctx context.Context, categoryID, title string) (models.Subcategory, error) {
	row := s.pool.QueryRow(ctx, `
		INSERT INTO subcategories (category_id, title, order_index)
		VALUES ($1, $2, (SELECT COALESCE(MAX(order_index) + 1, 0) FROM subcategories WHERE category_id = $1))
		RETURNING `+subcategoryColumns, categoryID, title)
	return scanSubcategory(row)
}

func (s *CurriculumStore) UpdateSubcategory(ctx context.Context, id, title string) (models.Subcategory, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE subcategories SET title = $2
		WHERE id = $1
		RETURNING `+subcategoryColumns, id, title)
	return scanSubcategory(row)
}

func (s *CurriculumStore) DeleteSubcategory(ctx context.Context, id string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM subcategories WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete subcategory: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (s *CurriculumStore) ReorderSubcategories(ctx context.Context, categoryID string, ids []string) error {
	return s.reorder(ctx, "subcategories", "category_id", categoryID, ids)
}

// -----------------------------------------------------------------------------
// Lessons (level 4)
// -----------------------------------------------------------------------------

const lessonColumns = `id::text, subcategory_id::text, title, status, order_index,
	content_json::text, content_html,
	problem_json::text, problem_html,
	answer_key, explanation_json::text, explanation_html,
	created_at, updated_at`

func scanLesson(row pgx.Row) (models.Lesson, error) {
	var (
		l                        models.Lesson
		contentJSON, problemJSON string
		explanationJSON          string
	)
	err := row.Scan(
		&l.ID, &l.SubcategoryID, &l.Title, &l.Status, &l.OrderIndex,
		&contentJSON, &l.ContentHTML,
		&problemJSON, &l.ProblemHTML,
		&l.AnswerKey, &explanationJSON, &l.ExplanationHTML,
		&l.CreatedAt, &l.UpdatedAt,
	)
	if err != nil {
		return l, err
	}
	l.ContentJSON = json.RawMessage(contentJSON)
	l.ProblemJSON = json.RawMessage(problemJSON)
	l.ExplanationJSON = json.RawMessage(explanationJSON)
	l.Hints = make([]models.LessonHint, 0, 4)
	return l, nil
}

// ListLessons returns lightweight lesson rows, optionally scoped by
// subcategory and/or status.
func (s *CurriculumStore) ListLessons(ctx context.Context, subcategoryID, status string) ([]models.LessonSummary, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT l.id::text, l.subcategory_id::text, l.title, l.status, l.order_index,
		       (SELECT COUNT(*) FROM lesson_hints h WHERE h.lesson_id = l.id)::int,
		       l.updated_at
		FROM lessons l
		WHERE (NULLIF($1, '') IS NULL OR l.subcategory_id = NULLIF($1, '')::uuid)
		  AND (NULLIF($2, '') IS NULL OR l.status = $2)
		ORDER BY l.order_index ASC, l.title ASC`, subcategoryID, status)
	if err != nil {
		return nil, fmt.Errorf("list lessons: %w", err)
	}
	defer rows.Close()

	lessons := make([]models.LessonSummary, 0, 32)
	for rows.Next() {
		var summary models.LessonSummary
		if err := rows.Scan(
			&summary.ID, &summary.SubcategoryID, &summary.Title, &summary.Status,
			&summary.OrderIndex, &summary.HintCount, &summary.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan lesson summary: %w", err)
		}
		lessons = append(lessons, summary)
	}
	return lessons, rows.Err()
}

// GetLesson loads the full lesson document plus its ordered hints.
func (s *CurriculumStore) GetLesson(ctx context.Context, id string) (models.Lesson, error) {
	lesson, err := scanLesson(s.pool.QueryRow(ctx, `SELECT `+lessonColumns+` FROM lessons WHERE id = $1`, id))
	if err != nil {
		return lesson, err
	}

	rows, err := s.pool.Query(ctx, `
		SELECT id::text, hint_order, hint_text
		FROM lesson_hints
		WHERE lesson_id = $1
		ORDER BY hint_order ASC`, id)
	if err != nil {
		return lesson, fmt.Errorf("list hints: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var hint models.LessonHint
		if err := rows.Scan(&hint.ID, &hint.HintOrder, &hint.HintText); err != nil {
			return lesson, fmt.Errorf("scan hint: %w", err)
		}
		lesson.Hints = append(lesson.Hints, hint)
	}
	return lesson, rows.Err()
}

// LessonInput carries an already-validated lesson for creation.
type LessonInput struct {
	SubcategoryID   string
	Title           string
	Status          string
	OrderIndex      *int
	ContentJSON     json.RawMessage
	ContentHTML     *string
	ProblemJSON     json.RawMessage
	ProblemHTML     *string
	AnswerKey       string
	ExplanationJSON json.RawMessage
	ExplanationHTML *string
	Hints           []string
}

func (s *CurriculumStore) CreateLesson(ctx context.Context, in LessonInput) (models.Lesson, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.Lesson{}, fmt.Errorf("begin lesson tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	orderIndex := 0
	if in.OrderIndex != nil {
		orderIndex = *in.OrderIndex
	} else if err := tx.QueryRow(ctx, `
		SELECT COALESCE(MAX(order_index) + 1, 0)
		FROM lessons WHERE subcategory_id = $1`, in.SubcategoryID).Scan(&orderIndex); err != nil {
		return models.Lesson{}, fmt.Errorf("next lesson order: %w", err)
	}

	var lessonID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO lessons (
			subcategory_id, title, status, order_index,
			content_json, content_html, problem_json, problem_html,
			answer_key, explanation_json, explanation_html
		) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8, $9, $10::jsonb, $11)
		RETURNING id::text`,
		in.SubcategoryID, in.Title, in.Status, orderIndex,
		string(in.ContentJSON), in.ContentHTML, string(in.ProblemJSON), in.ProblemHTML,
		in.AnswerKey, string(in.ExplanationJSON), in.ExplanationHTML,
	).Scan(&lessonID); err != nil {
		return models.Lesson{}, fmt.Errorf("insert lesson: %w", err)
	}

	if err := insertHints(ctx, tx, lessonID, in.Hints); err != nil {
		return models.Lesson{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return models.Lesson{}, fmt.Errorf("commit lesson tx: %w", err)
	}
	return s.GetLesson(ctx, lessonID)
}

// LessonPatch is a partial update. Nil fields are left untouched; a non-nil
// Hints pointer replaces the whole hint list (empty slice deletes all hints).
type LessonPatch struct {
	Title           *string
	Status          *string
	ContentJSON     json.RawMessage
	ContentHTML     *string
	ProblemJSON     json.RawMessage
	ProblemHTML     *string
	AnswerKey       *string
	ExplanationJSON json.RawMessage
	ExplanationHTML *string
	Hints           *[]string
}

func (s *CurriculumStore) UpdateLesson(ctx context.Context, id string, patch LessonPatch) (models.Lesson, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.Lesson{}, fmt.Errorf("begin lesson update tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	args := []any{id}
	sets := make([]string, 0, 10)
	add := func(column, placeholder string, value any) {
		args = append(args, value)
		sets = append(sets, fmt.Sprintf("%s = %s", column, fmt.Sprintf(placeholder, len(args))))
	}

	if patch.Title != nil {
		add("title", "$%d", *patch.Title)
	}
	if patch.Status != nil {
		add("status", "$%d", *patch.Status)
	}
	if patch.ContentJSON != nil {
		add("content_json", "$%d::jsonb", string(patch.ContentJSON))
	}
	if patch.ContentHTML != nil {
		add("content_html", "$%d", *patch.ContentHTML)
	}
	if patch.ProblemJSON != nil {
		add("problem_json", "$%d::jsonb", string(patch.ProblemJSON))
	}
	if patch.ProblemHTML != nil {
		add("problem_html", "$%d", *patch.ProblemHTML)
	}
	if patch.AnswerKey != nil {
		add("answer_key", "$%d", *patch.AnswerKey)
	}
	if patch.ExplanationJSON != nil {
		add("explanation_json", "$%d::jsonb", string(patch.ExplanationJSON))
	}
	if patch.ExplanationHTML != nil {
		add("explanation_html", "$%d", *patch.ExplanationHTML)
	}

	if len(sets) == 0 && patch.Hints == nil {
		return models.Lesson{}, ErrNothingToUpdate
	}

	if len(sets) > 0 {
		query := `UPDATE lessons SET ` + strings.Join(sets, ", ") + ` WHERE id = $1 RETURNING id::text`
		var updatedID string
		if err := tx.QueryRow(ctx, query, args...).Scan(&updatedID); err != nil {
			return models.Lesson{}, err
		}
	} else {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM lessons WHERE id = $1)`, id).Scan(&exists); err != nil {
			return models.Lesson{}, err
		}
		if !exists {
			return models.Lesson{}, pgx.ErrNoRows
		}
	}

	if patch.Hints != nil {
		if _, err := tx.Exec(ctx, `DELETE FROM lesson_hints WHERE lesson_id = $1`, id); err != nil {
			return models.Lesson{}, fmt.Errorf("clear hints: %w", err)
		}
		if err := insertHints(ctx, tx, id, *patch.Hints); err != nil {
			return models.Lesson{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return models.Lesson{}, fmt.Errorf("commit lesson update tx: %w", err)
	}
	return s.GetLesson(ctx, id)
}

func insertHints(ctx context.Context, tx pgx.Tx, lessonID string, hints []string) error {
	for i, hint := range hints {
		if _, err := tx.Exec(ctx, `
			INSERT INTO lesson_hints (lesson_id, hint_order, hint_text)
			VALUES ($1, $2, $3)`, lessonID, i+1, hint); err != nil {
			return fmt.Errorf("insert hint %d: %w", i+1, err)
		}
	}
	return nil
}

func (s *CurriculumStore) DeleteLesson(ctx context.Context, id string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM lessons WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete lesson: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (s *CurriculumStore) ReorderLessons(ctx context.Context, subcategoryID string, ids []string) error {
	return s.reorder(ctx, "lessons", "subcategory_id", subcategoryID, ids)
}

// reorder assigns 0..n-1 and verifies every id belongs to the given scope.
// table/scopeColumn come only from internal constants, never from user input.
func (s *CurriculumStore) reorder(ctx context.Context, table, scopeColumn, scopeID string, ids []string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin reorder tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	for index, id := range ids {
		var tag pgconn.CommandTag
		if scopeColumn == "" {
			tag, err = tx.Exec(ctx, `UPDATE `+table+` SET order_index = $2 WHERE id = $1`, id, index)
		} else {
			tag, err = tx.Exec(ctx, `UPDATE `+table+` SET order_index = $2 WHERE id = $1 AND `+scopeColumn+` = $3`, id, index, scopeID)
		}
		if err != nil {
			return fmt.Errorf("reorder %s: %w", table, err)
		}
		if tag.RowsAffected() == 0 {
			return ErrReorderNotFound
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit reorder tx: %w", err)
	}
	return nil
}

// -----------------------------------------------------------------------------
// Student navigation tree
// -----------------------------------------------------------------------------

// StudentTree builds the lightweight, published-only navigation tree for one
// student's school, marking solved lessons from student_progress.
func (s *CurriculumStore) StudentTree(ctx context.Context, schoolID, userID string) ([]models.TreeCategory, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT c.id::text, c.title, c.order_index,
		       sc.id::text, sc.title, sc.order_index,
		       l.id::text, l.title, l.order_index,
		       COALESCE(sp.is_solved, FALSE),
		       l.problem_html, l.answer_key
		FROM categories c
		LEFT JOIN subcategories sc ON sc.category_id = c.id
		LEFT JOIN lessons l ON l.subcategory_id = sc.id AND l.status = 'published'
		LEFT JOIN student_progress sp ON sp.lesson_id = l.id AND sp.user_id = $2
		WHERE c.school_id = $1
		ORDER BY c.order_index ASC, c.title ASC,
		         sc.order_index ASC, sc.title ASC,
		         l.order_index ASC, l.title ASC`, schoolID, userID)
	if err != nil {
		return nil, fmt.Errorf("student tree: %w", err)
	}
	defer rows.Close()

	tree := make([]models.TreeCategory, 0, 16)
	categoryIndex := make(map[string]int, 16)

	for rows.Next() {
		var (
			categoryID, categoryTitle string
			categoryOrder             int
			subcategoryID             *string
			subcategoryTitle          *string
			subcategoryOrder          *int
			lessonID                  *string
			lessonTitle               *string
			lessonOrder               *int
			isSolved                  bool
			problemHTML               *string
			answerKey                 *string
		)
		if err := rows.Scan(
			&categoryID, &categoryTitle, &categoryOrder,
			&subcategoryID, &subcategoryTitle, &subcategoryOrder,
			&lessonID, &lessonTitle, &lessonOrder, &isSolved,
			&problemHTML, &answerKey,
		); err != nil {
			return nil, fmt.Errorf("scan tree row: %w", err)
		}

		index, ok := categoryIndex[categoryID]
		if !ok {
			index = len(tree)
			categoryIndex[categoryID] = index
			tree = append(tree, models.TreeCategory{
				ID:            categoryID,
				Title:         categoryTitle,
				OrderIndex:    categoryOrder,
				Subcategories: make([]models.TreeSubcategory, 0),
			})
		}
		if subcategoryID == nil {
			continue
		}

		subcategories := tree[index].Subcategories
		subIndex := -1
		for i := range subcategories {
			if subcategories[i].ID == *subcategoryID {
				subIndex = i
				break
			}
		}
		if subIndex == -1 {
			subIndex = len(subcategories)
			subcategories = append(subcategories, models.TreeSubcategory{
				ID:         *subcategoryID,
				Title:      *subcategoryTitle,
				OrderIndex: *subcategoryOrder,
				Lessons:    make([]models.TreeLesson, 0),
			})
			tree[index].Subcategories = subcategories
		}
		if lessonID == nil {
			continue
		}

		isSummary := richtext.IsSummaryLesson(problemHTML, *answerKey)
		var pointValue *int
		if isSummary {
			one := 1
			pointValue = &one
		}
		tree[index].Subcategories[subIndex].Lessons = append(
			tree[index].Subcategories[subIndex].Lessons,
			models.TreeLesson{
				ID:         *lessonID,
				Title:      *lessonTitle,
				OrderIndex: *lessonOrder,
				IsSolved:   isSolved,
				IsSummary:  isSummary,
				PointValue: pointValue,
			},
		)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate tree: %w", err)
	}
	return tree, nil
}
