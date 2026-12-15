package store

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"osn-lms/internal/models"
)

// profileColumns selects a user row joined with its school. Keep in sync with
// scanProfile.
const profileColumns = `u.id::text, u.username, u.role, u.status, u.school_id::text,
	u.full_name, u.class, u.avatar_url, u.is_profile_completed,
	u.total_points, u.created_at, u.updated_at, s.name`

func scanProfile(row pgx.Row) (models.Profile, error) {
	var p models.Profile
	err := row.Scan(
		&p.ID, &p.Username, &p.Role, &p.Status, &p.SchoolID,
		&p.FullName, &p.Class, &p.AvatarURL, &p.IsProfileCompleted,
		&p.TotalPoints, &p.CreatedAt, &p.UpdatedAt, &p.SchoolName,
	)
	return p, err
}

// StudentStore holds admin student-management, onboarding, profile, and
// leaderboard queries.
type StudentStore struct {
	pool *pgxpool.Pool
}

func NewStudentStore(pool *pgxpool.Pool) *StudentStore {
	return &StudentStore{pool: pool}
}

// ListStudents returns students (never admins) with their school name.
// Empty status/schoolID arguments disable that filter.
func (s *StudentStore) ListStudents(ctx context.Context, status, schoolID string) ([]models.Profile, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+profileColumns+`
		FROM users u
		LEFT JOIN schools s ON s.id = u.school_id
		WHERE u.role = 'student'
		  AND (NULLIF($1, '') IS NULL OR u.status = $1)
		  AND (NULLIF($2, '') IS NULL OR u.school_id = NULLIF($2, '')::uuid)
		ORDER BY u.username ASC`, status, schoolID)
	if err != nil {
		return nil, fmt.Errorf("list students: %w", err)
	}
	defer rows.Close()

	students := make([]models.Profile, 0, 32)
	for rows.Next() {
		profile, err := scanProfile(rows)
		if err != nil {
			return nil, fmt.Errorf("scan student: %w", err)
		}
		students = append(students, profile)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate students: %w", err)
	}
	return students, nil
}

// UpdateStatus changes a student's status. Admins are never matched.
func (s *StudentStore) UpdateStatus(ctx context.Context, id, status string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users SET status = $2
		WHERE id = $1 AND role = 'student'
		RETURNING `+userColumns, id, status)
	return scanUser(row)
}

// UpdateSchool corrects the student's school (admin-only correction).
func (s *StudentStore) UpdateSchool(ctx context.Context, id, schoolID string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users SET school_id = $2::uuid
		WHERE id = $1 AND role = 'student'
		RETURNING `+userColumns, id, schoolID)
	return scanUser(row)
}

// UpdateCredentials changes username and/or resets the password hash. A nil
// argument leaves that column untouched.
func (s *StudentStore) UpdateCredentials(ctx context.Context, id string, username, passwordHash *string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users
		SET username = COALESCE($2, username),
		    password_hash = COALESCE($3, password_hash)
		WHERE id = $1 AND role = 'student'
		RETURNING `+userColumns, id, username, passwordHash)
	return scanUser(row)
}

// CompleteOnboarding stores the student's profile and locks school_id. The
// WHERE clause makes the "only once" rule atomic.
func (s *StudentStore) CompleteOnboarding(ctx context.Context, id, fullName, class, schoolID string, avatarURL *string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users
		SET full_name = $2,
		    class = $3,
		    avatar_url = $4,
		    school_id = $5::uuid,
		    is_profile_completed = TRUE
		WHERE id = $1 AND role = 'student'
		  AND status = 'approved'
		  AND is_profile_completed = FALSE
		RETURNING `+userColumns, id, fullName, class, avatarURL, schoolID)
	return scanUser(row)
}

// UpdateProfile updates only the student-editable fields.
func (s *StudentStore) UpdateProfile(ctx context.Context, id, fullName, class string, avatarURL *string) (models.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users
		SET full_name = $2,
		    class = $3,
		    avatar_url = $4
		WHERE id = $1 AND role = 'student' AND is_profile_completed = TRUE
		RETURNING `+userColumns, id, fullName, class, avatarURL)
	return scanUser(row)
}

// Leaderboard ranks approved students in one school by the snapshot sum of
// student_progress.points_earned (ties broken by username ASC).
func (s *StudentStore) Leaderboard(ctx context.Context, schoolID string) ([]models.LeaderboardEntry, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT u.id::text, u.username, u.full_name, u.class, u.avatar_url,
		       COALESCE(SUM(sp.points_earned), 0)::int AS total_points
		FROM users u
		LEFT JOIN student_progress sp ON sp.user_id = u.id
		WHERE u.role = 'student'
		  AND u.status = 'approved'
		  AND u.is_profile_completed = TRUE
		  AND u.school_id = $1
		GROUP BY u.id
		ORDER BY total_points DESC, u.username ASC`, schoolID)
	if err != nil {
		return nil, fmt.Errorf("leaderboard: %w", err)
	}
	defer rows.Close()

	entries := make([]models.LeaderboardEntry, 0, 32)
	for rows.Next() {
		var entry models.LeaderboardEntry
		if err := rows.Scan(
			&entry.UserID, &entry.Username, &entry.FullName,
			&entry.Class, &entry.AvatarURL, &entry.TotalPoints,
		); err != nil {
			return nil, fmt.Errorf("scan leaderboard: %w", err)
		}
		entry.Rank = len(entries) + 1
		entries = append(entries, entry)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate leaderboard: %w", err)
	}
	return entries, nil
}
