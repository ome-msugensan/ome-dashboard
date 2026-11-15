-- Read-only review after installing organization_directory.sql.
-- Unmatched values are NOT necessarily mistakes. They may refer to another
-- school, a historical unit, an office, or a legitimate new organization.
-- Review against current records before assigning any alias or changing data.

SELECT 'Teaching Efficiency Rating' AS source, r.college, COUNT(*) AS records
FROM ter_faculty_records r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = c.name
LEFT JOIN ome_college_aliases a ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = a.alias
WHERE TRIM(r.college) <> '' AND c.id IS NULL AND a.college_id IS NULL
GROUP BY r.college ORDER BY records DESC, r.college;

SELECT 'Publications' AS source, r.school, r.college, COUNT(*) AS records
FROM scopus_publications r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = c.name
LEFT JOIN ome_college_aliases a ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = a.alias
WHERE LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND TRIM(r.college) <> '' AND c.id IS NULL AND a.college_id IS NULL
GROUP BY r.school, r.college ORDER BY records DESC, r.college;

SELECT 'Licensure' AS source, p.college, COUNT(*) AS programs
FROM licensure_programs p
LEFT JOIN ome_colleges c ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = c.name
LEFT JOIN ome_college_aliases a ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci = a.alias
WHERE TRIM(COALESCE(p.college,'')) <> '' AND c.id IS NULL AND a.college_id IS NULL
GROUP BY p.college ORDER BY programs DESC, p.college;

SELECT 'Teaching Efficiency Rating' AS source, r.college, r.department, COUNT(*) AS records
FROM ter_faculty_records r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias
WHERE TRIM(r.department)<>'' AND d.id IS NULL AND da.department_id IS NULL
GROUP BY r.college,r.department ORDER BY records DESC,r.college,r.department;

SELECT 'Publications' AS source, r.school, r.college, r.department, COUNT(*) AS records
FROM scopus_publications r
LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name
LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias
LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name
LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias
WHERE LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')
  AND TRIM(r.department)<>'' AND d.id IS NULL AND da.department_id IS NULL
GROUP BY r.school,r.college,r.department ORDER BY records DESC,r.college,r.department;

-- These affiliations must not be matched to MSU-General Santos units merely
-- because the college or department names look alike. Blank school is unknown.
SELECT CASE WHEN TRIM(COALESCE(school,''))='' THEN 'School not specified' ELSE 'Other school' END AS classification,
       school, college, department, COUNT(*) AS records
FROM scopus_publications
WHERE LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(COALESCE(school,'')),'–','-'),'—','-'),' ',''),CHAR(9),''))
      NOT IN ('msu-gsc','mindanaostateuniversity-generalsantos')
GROUP BY classification,school,college,department ORDER BY records DESC,school,college,department;

-- Survey offices and units are not automatically treated as departments.
SELECT office, unit, COUNT(*) AS responses FROM responses
GROUP BY office, unit ORDER BY responses DESC, office, unit;
