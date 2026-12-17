-- =============================================================================
-- OSN Informatika LMS - Synchronize users.total_points (Stage 10 audit fix)
-- Migration : 003_sync_total_points.sql
--
-- Solves now atomically add the permanent student_progress.points_earned
-- snapshot into users.total_points (used by /api/auth/me and the leaderboard).
-- This migration backfills existing rows so historical progress is reflected.
-- =============================================================================

UPDATE users u
SET total_points = totals.total_points
FROM (
    SELECT u2.id, COALESCE(SUM(sp.points_earned), 0)::int AS total_points
    FROM users u2
    LEFT JOIN student_progress sp ON sp.user_id = u2.id
    WHERE u2.role = 'student'
    GROUP BY u2.id
) totals
WHERE u.id = totals.id
  AND u.role = 'student'
  AND u.total_points <> totals.total_points;
