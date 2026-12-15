-- =============================================================================
-- OSN Informatika LMS - Curriculum management (Stage 4)
-- Migration : 002_curriculum.sql
-- Adds the missing ordering column on schools so the admin can reorder every
-- folder level (schools -> categories -> subcategories -> lessons) uniformly.
-- =============================================================================

ALTER TABLE schools
    ADD COLUMN IF NOT EXISTS order_index INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_schools_order
    ON schools (order_index ASC, name ASC);
