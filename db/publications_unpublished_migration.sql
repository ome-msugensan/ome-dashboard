-- Preserve all existing records; publications start in the active list.
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS is_unpublished TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS unpublished_reason VARCHAR(500) NOT NULL DEFAULT '';
