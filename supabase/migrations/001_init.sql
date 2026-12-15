-- =============================================================================
-- OSN Informatika LMS - Initial Schema
-- Migration : 001_init.sql
-- Target    : PostgreSQL 15+ (Supabase, region ap-southeast-1)
-- Reference : PRD.md v3.0 (2026-12-15)
-- Apply     : supabase db push   (or paste into Supabase SQL Editor)
--
-- Hierarchy: schools (L1) -> categories (L2) -> subcategories (L3) -> lessons (L4)
-- Auth model: all access goes through the Go API using the service role, which
--             bypasses RLS. RLS is enabled with no policies so that anon/public
--             keys cannot read or write these tables directly.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Shared helper: keep updated_at in sync (users, lessons)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- Level 1: schools (folder sekolah)
-- -----------------------------------------------------------------------------
CREATE TABLE schools (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL,
    description TEXT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- users (admin/tentor + siswa)
-- -----------------------------------------------------------------------------
CREATE TABLE users (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username             VARCHAR(50) NOT NULL UNIQUE,
    password_hash        TEXT NOT NULL,
    role                 VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'student')),
    status               VARCHAR(15) NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    school_id            UUID NULL REFERENCES schools(id) ON DELETE SET NULL,
    full_name            VARCHAR(120) NULL,
    class                VARCHAR(5) NULL CHECK (class IN ('X', 'XI')),
    avatar_url           TEXT NULL,
    is_profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
    total_points         INT NOT NULL DEFAULT 0 CHECK (total_points >= 0),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Leaderboard per sekolah (PRD 5.5): approved + profil lengkap, urut poin lalu username.
CREATE INDEX idx_users_leaderboard
    ON users (school_id, total_points DESC, username ASC)
    WHERE role = 'student' AND status = 'approved' AND is_profile_completed = TRUE;

-- Admin: daftar siswa per sekolah + filter status.
CREATE INDEX idx_users_school_status
    ON users (school_id, status)
    WHERE role = 'student';

-- Admin: daftar siswa lintas sekolah berdasarkan status (tab pending/approved/suspended).
CREATE INDEX idx_users_status
    ON users (status)
    WHERE role = 'student';

-- -----------------------------------------------------------------------------
-- Level 2: categories (folder bidang utama)
-- -----------------------------------------------------------------------------
CREATE TABLE categories (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id  UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    title      VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_school_order
    ON categories (school_id, order_index ASC);

-- -----------------------------------------------------------------------------
-- Level 3: subcategories (folder sub-bidang)
-- -----------------------------------------------------------------------------
CREATE TABLE subcategories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    title       VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subcategories_category_order
    ON subcategories (category_id, order_index ASC);

-- -----------------------------------------------------------------------------
-- Level 4: lessons (materi + soal + petunjuk + pembahasan)
-- JSON columns hold the Tiptap editor documents; *_html holds the static KaTeX
-- render served to students (PRD 2, 5.2).
-- answer_key uses the OSN short-answer format: digits (e.g. -15) or UPPERCASE
-- letters without spaces (e.g. YA). The backend normalizes student input before
-- comparing, so the key should be stored in that normalized form.
-- -----------------------------------------------------------------------------
CREATE TABLE lessons (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subcategory_id   UUID NOT NULL REFERENCES subcategories(id) ON DELETE CASCADE,
    title            VARCHAR(200) NOT NULL DEFAULT 'Materi Baru (Draft)',
    status           VARCHAR(15) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    order_index      INT NOT NULL DEFAULT 0,

    content_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
    content_html     TEXT NULL,
    problem_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
    problem_html     TEXT NULL,
    answer_key       VARCHAR(100) NOT NULL DEFAULT '',
    explanation_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    explanation_html TEXT NULL,

    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_lessons_updated_at
    BEFORE UPDATE ON lessons
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Navigasi pohon materi siswa: hanya materi published, urut order_index.
CREATE INDEX idx_lessons_published
    ON lessons (subcategory_id, order_index ASC)
    WHERE status = 'published';

-- Admin editor: daftar materi draft + published per sub-bidang.
CREATE INDEX idx_lessons_subcategory_status_order
    ON lessons (subcategory_id, status, order_index ASC);

-- -----------------------------------------------------------------------------
-- Sequential hints (petunjuk berurutan 1..N)
-- -----------------------------------------------------------------------------
CREATE TABLE lesson_hints (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id  UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hint_order INT NOT NULL CHECK (hint_order >= 1),
    hint_text  TEXT NOT NULL,
    UNIQUE (lesson_id, hint_order)
);

-- -----------------------------------------------------------------------------
-- Progres siswa per materi
-- points_earned adalah snapshot permanen saat pertama kali solved, sehingga
-- perubahan jumlah hint di masa depan tidak mengubah skor historis (PRD 5.3).
-- -----------------------------------------------------------------------------
CREATE TABLE student_progress (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id             UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hints_opened          INT NOT NULL DEFAULT 0 CHECK (hints_opened >= 0),
    attempt_count         INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    last_wrong_attempt_at TIMESTAMPTZ NULL,
    is_solved             BOOLEAN NOT NULL DEFAULT FALSE,
    points_earned         INT NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    solved_at             TIMESTAMPTZ NULL,
    UNIQUE (user_id, lesson_id)
);

-- Pengecekan progres siswa pada satu materi sudah dicakup UNIQUE (user_id, lesson_id).
-- Index tambahan untuk statistik per materi (monitoring admin).
CREATE INDEX idx_student_progress_lesson
    ON student_progress (lesson_id, is_solved);

-- -----------------------------------------------------------------------------
-- Row Level Security: deny by default for anon/authenticated.
-- The Go backend connects with the service role (BYPASSRLS) and enforces
-- authorization itself (PRD 6.4).
-- -----------------------------------------------------------------------------
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE subcategories ENABLE ROW LEVEL SECURITY;
ALTER TABLE lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_hints ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_progress ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Seed: default admin account
-- username : admin
-- password : Admin#12345   (bcrypt cost 12 - CHANGE IT after first login)
-- -----------------------------------------------------------------------------
INSERT INTO users (username, password_hash, role, status, full_name, is_profile_completed)
VALUES (
    'admin',
    '$2b$12$ygVYg02RCDOXxXA1eLm0IuOMA3PancdsXh6Q58.Ne7Jm/RKDX7vpC',
    'admin',
    'approved',
    'Administrator',
    TRUE
)
ON CONFLICT (username) DO NOTHING;
