-- Content engine, Production line epic (E01), story 1.
-- Additive only: new tables and optional columns. Nothing is dropped or
-- rewritten, so undoing this migration loses no existing data.

-- Titles: the script, the Review, cost, Personas and the manual-fix mark.
ALTER TABLE titles
  ADD COLUMN IF NOT EXISTS persona_slugs TEXT[],
  ADD COLUMN IF NOT EXISTS script_text TEXT,
  ADD COLUMN IF NOT EXISTS review_text TEXT,
  ADD COLUMN IF NOT EXISTS script_target_words INT,
  ADD COLUMN IF NOT EXISTS regen_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_cost_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS needed_manual_fix BOOLEAN;

COMMENT ON COLUMN titles.persona_slugs IS
  'Host Personas of this Book''s Episode. NULL means the Book is on the older chapter-narration path.';

-- Approvals: one row per request sent to the owner (audio, then final post).
CREATE TABLE IF NOT EXISTS approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id UUID NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('audio', 'final_post')),
  attempt INT NOT NULL DEFAULT 1,
  answer TEXT CHECK (answer IN ('approved', 'rejected')),
  reason TEXT,
  requested_at TIMESTAMPTZ,
  reminded_at TIMESTAMPTZ,
  answered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (title_id, kind, attempt)
);

CREATE INDEX IF NOT EXISTS idx_approvals_title ON approvals(title_id);

-- Book costs: one row per paid call's usage (tokens in, tokens out, characters).
CREATE TABLE IF NOT EXISTS book_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id UUID NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  service TEXT NOT NULL,
  units NUMERIC NOT NULL,
  unit_kind TEXT NOT NULL,
  cost_usd NUMERIC(12, 6) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_book_costs_title ON book_costs(title_id);
CREATE INDEX IF NOT EXISTS idx_book_costs_created ON book_costs(created_at);

-- Settings: owner-adjustable values. The monthly spend limit starts at $25.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO settings (key, value)
VALUES ('monthly_spend_limit_usd', '25'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Only the service role (the worker and the server) may touch these tables.
-- Row level security with no policies blocks the public and logged-in browser keys.
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE book_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
