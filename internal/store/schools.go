package store

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"

	"osn-lms/internal/models"
)

// SchoolStore is the data-access layer for public.schools.
type SchoolStore struct {
	pool *pgxpool.Pool
}

func NewSchoolStore(pool *pgxpool.Pool) *SchoolStore {
	return &SchoolStore{pool: pool}
}

// ListActive returns the schools a student may pick during onboarding.
func (s *SchoolStore) ListActive(ctx context.Context) ([]models.School, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, name
		FROM schools
		WHERE is_active = TRUE
		ORDER BY order_index ASC, name ASC`)
	if err != nil {
		return nil, fmt.Errorf("list schools: %w", err)
	}
	defer rows.Close()

	schools := make([]models.School, 0, 16)
	for rows.Next() {
		var school models.School
		if err := rows.Scan(&school.ID, &school.Name); err != nil {
			return nil, fmt.Errorf("scan school: %w", err)
		}
		schools = append(schools, school)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate schools: %w", err)
	}
	return schools, nil
}

// ActiveExists reports whether an active school with the given id exists.
func (s *SchoolStore) ActiveExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM schools WHERE id = $1 AND is_active = TRUE)`, id,
	).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("check school: %w", err)
	}
	return exists, nil
}
