-- Publish gate (INV-2): close direct access to the tables from migration 001.
-- Without row level security, the public browser key could read an unpublished
-- script or Review, or set a Book to "published" without the owner's approval.
--
-- Row level security with no policies blocks the public and logged-in browser
-- keys. The website's server and the worker use the service role, which is not
-- affected. No data is changed; undo with DISABLE ROW LEVEL SECURITY.

ALTER TABLE feeds ENABLE ROW LEVEL SECURITY;
ALTER TABLE titles ENABLE ROW LEVEL SECURITY;
ALTER TABLE chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE pipeline_logs ENABLE ROW LEVEL SECURITY;
