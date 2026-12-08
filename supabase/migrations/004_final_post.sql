-- Content engine, Production line epic (E01), story 3: approve the Final post and publish.
-- Additive only: two optional columns. Nothing is dropped or rewritten, so
-- undoing this migration loses no existing data.

-- The Episode description, part of the web copy the owner approves. The Episode
-- title uses the existing chapters.chapter_title; the Review uses titles.review_text.
ALTER TABLE chapters
  ADD COLUMN IF NOT EXISTS description TEXT;

-- How many times the owner has rejected this Book's Final post since it was
-- last named. Three rejections stop the Book.
ALTER TABLE titles
  ADD COLUMN IF NOT EXISTS post_reject_count INT NOT NULL DEFAULT 0;

-- The manual-fix record (E01-REQ-24) uses titles.needed_manual_fix, which
-- migration 002 already created, and "manual_fix" rows in pipeline_logs.
COMMENT ON COLUMN titles.needed_manual_fix IS
  'Set when the Book is published: true if someone changed its text, audio or state by hand. A rejection is not a manual fix.';
