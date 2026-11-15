-- Run after organization_directory.sql and organization_directory_aliases.sql.
-- No CREATE VIEW permission is required. Designed for MariaDB on InfinityFree.
-- Keeps original text, scores, publications and external affiliations intact.
-- Back up first. Unmatched and outside-school values remain unlinked.
ALTER TABLE ter_faculty_records ADD COLUMN IF NOT EXISTS organization_college_id INT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS organization_department_id INT UNSIGNED NULL;
ALTER TABLE scopus_publications ADD COLUMN IF NOT EXISTS organization_college_id INT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS organization_department_id INT UNSIGNED NULL;
ALTER TABLE licensure_programs ADD COLUMN IF NOT EXISTS organization_college_id INT UNSIGNED NULL;
ALTER TABLE responses ADD COLUMN IF NOT EXISTS organization_college_id INT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS organization_department_id INT UNSIGNED NULL;

UPDATE ter_faculty_records r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias
SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id), r.updated_at=r.updated_at;
UPDATE scopus_publications r
LEFT JOIN ome_colleges c ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias
SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id), r.updated_at=r.updated_at;
UPDATE licensure_programs p
LEFT JOIN ome_colleges c ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
SET p.organization_college_id=COALESCE(c.id,ca.college_id);
UPDATE responses r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias
SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id);

-- Add constraints only once; the department/college pair must be consistent.
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='ter_faculty_records' AND CONSTRAINT_NAME='ome_ter_college_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE ter_faculty_records ADD CONSTRAINT ome_ter_college_fk FOREIGN KEY (organization_college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='responses' AND CONSTRAINT_NAME='ome_survey_college_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE responses ADD CONSTRAINT ome_survey_college_fk FOREIGN KEY (organization_college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='responses' AND CONSTRAINT_NAME='ome_survey_department_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE responses ADD CONSTRAINT ome_survey_department_fk FOREIGN KEY (organization_college_id,organization_department_id) REFERENCES ome_departments(college_id,id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='ter_faculty_records' AND CONSTRAINT_NAME='ome_ter_department_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE ter_faculty_records ADD CONSTRAINT ome_ter_department_fk FOREIGN KEY (organization_college_id,organization_department_id) REFERENCES ome_departments(college_id,id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='scopus_publications' AND CONSTRAINT_NAME='ome_pub_college_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE scopus_publications ADD CONSTRAINT ome_pub_college_fk FOREIGN KEY (organization_college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='scopus_publications' AND CONSTRAINT_NAME='ome_pub_department_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE scopus_publications ADD CONSTRAINT ome_pub_department_fk FOREIGN KEY (organization_college_id,organization_department_id) REFERENCES ome_departments(college_id,id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
SET @ome_fk_exists=(SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='licensure_programs' AND CONSTRAINT_NAME='ome_lic_college_fk');
SET @ome_fk_sql=IF(@ome_fk_exists=0,'ALTER TABLE licensure_programs ADD CONSTRAINT ome_lic_college_fk FOREIGN KEY (organization_college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT','SELECT 1');
PREPARE ome_fk_stmt FROM @ome_fk_sql; EXECUTE ome_fk_stmt; DEALLOCATE PREPARE ome_fk_stmt;
