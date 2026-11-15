-- Run once on the existing OME database before uploading the updated files.
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS doi VARCHAR(255) NOT NULL DEFAULT '' AFTER volume_issue;
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS scopus_eid VARCHAR(100) NOT NULL DEFAULT '' AFTER doi;
