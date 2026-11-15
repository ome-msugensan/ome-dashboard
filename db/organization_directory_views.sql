-- Optional, read-only integration views. Install the directory and alias
-- scripts first. These views do not modify original names or records.
-- They are NOT a replacement for updating the website's forms and APIs.

CREATE OR REPLACE VIEW ome_ter_affiliation_review AS
SELECT r.id AS record_id, r.college AS original_college, r.department AS original_department,
       COALESCE(c.id, ca.college_id) AS college_id,
       COALESCE(d.id, da.department_id) AS department_id
FROM ter_faculty_records r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias;

CREATE OR REPLACE VIEW ome_publication_affiliation_review AS
SELECT r.id AS record_id, r.school, r.college AS original_college, r.department AS original_department,
       CASE WHEN TRIM(COALESCE(r.school,''))='' THEN 'unknown'
            WHEN LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos') THEN 'msu-gsc'
            ELSE 'external' END AS school_scope,
       COALESCE(c.id, ca.college_id) AS college_id,
       COALESCE(d.id, da.department_id) AS department_id
FROM scopus_publications r
LEFT JOIN ome_colleges c ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias;

CREATE OR REPLACE VIEW ome_licensure_affiliation_review AS
SELECT p.program_id, p.college AS original_college, COALESCE(c.id,ca.college_id) AS college_id
FROM licensure_programs p
LEFT JOIN ome_colleges c ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias;

-- Survey units can also be offices, service counters or historical combined
-- departments. Only explicit directory names/aliases receive links.
CREATE OR REPLACE VIEW ome_survey_affiliation_review AS
SELECT r.id AS record_id, r.office AS original_college, r.unit AS original_department,
       COALESCE(c.id,ca.college_id) AS college_id,
       COALESCE(d.id,da.department_id) AS department_id
FROM responses r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias;
