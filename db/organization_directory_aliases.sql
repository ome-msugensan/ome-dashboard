-- Explicit name variants observed in the 11 November 2026 OME export.
-- Install organization_directory.sql first. Existing records are not changed.
-- Match publication records to these aliases only when their school is MSU-GSC;
-- the same college or department name can occur at another institution.

-- Retain current names as aliases so that later directory renames can still
-- resolve existing historical text to the same stable identifiers.
INSERT IGNORE INTO ome_college_aliases (alias,college_id) SELECT name,id FROM ome_colleges;
INSERT IGNORE INTO ome_department_aliases (college_id,alias,department_id) SELECT college_id,name,id FROM ome_departments;

INSERT IGNORE INTO ome_college_aliases (alias, college_id)
SELECT a.alias, c.id FROM ome_colleges c JOIN (
 SELECT 'College of Business Administration & Accountancy' AS alias, 'College of Business Administration and Accountancy' AS college
 UNION ALL SELECT 'COA','College of Agriculture'
 UNION ALL SELECT 'CBAA','College of Business Administration and Accountancy'
 UNION ALL SELECT 'COED','College of Education'
 UNION ALL SELECT 'COE','College of Engineering'
 UNION ALL SELECT 'CFAS','College of Fisheries and Aquatic Sciences'
 UNION ALL SELECT 'CHS','College of Health Sciences'
 UNION ALL SELECT 'CNSM','College of Natural Sciences and Mathematics'
 UNION ALL SELECT 'CSSH','College of Social Sciences and Humanities'
 UNION ALL SELECT 'IIAIS','Institute of Islamic, Arabic, and International Studies'
 UNION ALL SELECT 'OVCREI','Office of the Vice Chancellor for Research, Extension, and Innovation'
) a ON c.name=a.college;

INSERT IGNORE INTO ome_department_aliases (college_id, alias, department_id)
SELECT c.id, a.alias, d.id FROM ome_colleges c
JOIN (
 SELECT 'College of Agriculture' AS college, 'Department of Animal Science' AS alias, 'Animal Science' AS department
 UNION ALL SELECT 'College of Agriculture','Department of Agricultural and Biosystems Engineering','Agricultural and Biosystems Engineering'
 UNION ALL SELECT 'College of Business Administration and Accountancy','ECONOMICS, MANAGEMENT & MARKETING','Economics, Management and Marketing'
 UNION ALL SELECT 'College of Education','Bachelor of Elementary Education Department','Elementary Education'
 UNION ALL SELECT 'College of Education','Bachelor of Physical Education Department','Physical Education'
 UNION ALL SELECT 'College of Education','Bachelor of Secondary Education Department','Secondary Education'
 UNION ALL SELECT 'College of Education','Department of Secondary Education','Secondary Education'
 UNION ALL SELECT 'College of Engineering','ELECTRONICS AND COMMUNICATION ENGINEERING','Electronics and Communications Engineering'
 UNION ALL SELECT 'College of Engineering','Mechanical Engineering Department','Mechanical Engineering'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','AQUACULTURE DEPARTMENT','Aquaculture'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','Department of Aquaculture','Aquaculture'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','FISH PROCESSING & MARINE BIOLOGY','Fish Processing and Marine Biology'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','Department of Fish Processing and Marine Biology','Fish Processing and Marine Biology'
 UNION ALL SELECT 'College of Medicine','Community & Allied Services Department','Community and Allied Services'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Mathematics Department','Mathematics'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Chemistry Department','Chemistry'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Department of Biological Sciences and Environmental Studies','Biological Sciences and Environmental Studies'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','INFORMATION TECHNOLOGY & PHYSICS','Information Technology and Physics'
 UNION ALL SELECT 'College of Social Sciences and Humanities','English Department','English'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of Political Science','Political Science'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of Sociology','Sociology'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of Psychology','Psychology'
 UNION ALL SELECT 'College of Business Administration and Accountancy','Department of Accountancy','Accountancy'
 UNION ALL SELECT 'College of Business Administration and Accountancy','Department of Economics, Management, & Marketing','Economics, Management and Marketing'
 UNION ALL SELECT 'College of Education','Department of Elementary Education','Elementary Education'
 UNION ALL SELECT 'College of Education','Department of Physical Education','Physical Education'
 UNION ALL SELECT 'College of Engineering','Department of Civil Engineering','Civil Engineering'
 UNION ALL SELECT 'College of Engineering','Department of Electrical Engineering','Electrical Engineering'
 UNION ALL SELECT 'College of Engineering','Department of Mechanical Engineering','Mechanical Engineering'
 UNION ALL SELECT 'College of Engineering','Department of Engineering Technology','Engineering Technology'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','Department of Fish Processing & Marine Biology','Fish Processing and Marine Biology'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Department of Mathematics','Mathematics'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Department of Chemistry','Chemistry'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Department of Information Technology and Physics','Information Technology and Physics'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of English','English'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of Filipino','Filipino'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Department of History','History'
 UNION ALL SELECT 'Institute of Islamic, Arabic, and International Studies','Department of Islamic Studies','Islamic Studies'
 UNION ALL SELECT 'College of Health Sciences','Nursing Department','Nursing'
) a ON a.college=c.name
JOIN ome_departments d ON d.college_id=c.id AND d.name=a.department;
