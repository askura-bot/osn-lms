package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"osn-lms/internal/models"
)

// userColumns keeps every SELECT/INSERT ... RETURNING in sync with scanUser.
const userColumns = `id::text, username, password_hash, role, status, school_id::text,
	full_name, class, avatar_url, is_profile_completed, total_points, created_at, updated_at`

// UserStore is the data-access layer for public.users.
type UserStore struct {
	pool *pgxpool.Pool
}

func NewUserStore(pool *pgxpool.Pool) *UserStore {
	return &UserStore{pool: pool}
}

func scanUser(row pgx.Row) (models.User, error) {
	var u models.User
	err := row.Scan(
		&u.ID, &u.Username, &u.PasswordHash, &u.Role, &u.Status, &u.SchoolID,
		&u.FullName, &u.Class, &u.AvatarURL, &u.IsProfileCompleted,
		&u.TotalPoints, &u.CreatedAt, &u.UpdatedAt,
	)
	return u, err
}

// CreateStudent inserts a self-registered student with status 'pending'.
func (s *UserStore) CreateStudent(ctx context.Context, username, passwordHash string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		INSERT INTO users (username, password_hash, role, status)
		VALUES ($1, $2, 'student', 'pending')
		RETURNING `+userColumns, username, passwordHash)
	return scanUser(row)
}

func (s *UserStore) GetByUsername(ctx context.Context, username string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE username = $1`, username)
	return scanUser(row)
}

func (s *UserStore) GetByID(ctx context.Context, id string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE id = $1`, id)
	return scanUser(row)
}

// GetProfile returns the user plus the resolved school name for /api/auth/me.
func (s *UserStore) GetProfile(ctx context.Context, id string) (models.Profile, error) {
	row := s.pool.QueryRow(ctx, `
		SELECT `+profileColumns+`
		FROM users u
		LEFT JOIN schools s ON s.id = u.school_id
		WHERE u.id = $1`, id)
	return scanProfile(row)
}

// IsUniqueViolation reports whether err is a PostgreSQL unique constraint
// violation (SQLSTATE 23505), e.g. a duplicate username.
func IsUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
