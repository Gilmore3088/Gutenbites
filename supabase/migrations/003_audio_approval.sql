-- Content engine, Production line epic (E01), story 2: approve or reject the audio.
-- Additive only: one optional column. Nothing is dropped or rewritten, so
-- undoing this migration loses no existing data.

-- How many times the owner has rejected this Book's audio since it was last
-- named. Three rejections stop the Book (E01-REQ-20).
ALTER TABLE titles
  ADD COLUMN IF NOT EXISTS audio_reject_count INT NOT NULL DEFAULT 0;

-- The answer, note, reminder time and answer time use columns that migration
-- 002 already created on approvals (answer, reason, reminded_at, answered_at).
