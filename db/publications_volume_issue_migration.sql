-- Add the optional publication volume and issue without changing existing records.
-- Run once in the existing OME database before uploading the updated website files.
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS volume_issue VARCHAR(100) NOT NULL DEFAULT '' AFTER publication_venue;
