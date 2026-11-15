-- Shared organizational directory for the existing OME database.
-- This additive setup does not alter or overwrite historical records.
CREATE TABLE IF NOT EXISTS ome_colleges (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  kind ENUM('college','institute','office') NOT NULL DEFAULT 'college',
  active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY ome_colleges_name_unique (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ome_departments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  college_id INT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  kind ENUM('department','laboratory') NOT NULL DEFAULT 'department',
  active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY ome_departments_college_name_unique (college_id, name),
  UNIQUE KEY ome_departments_college_id_unique (college_id, id),
  CONSTRAINT ome_departments_college_fk FOREIGN KEY (college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Aliases are explicit: ambiguous or historical labels must not be guessed.
CREATE TABLE IF NOT EXISTS ome_college_aliases (
  alias VARCHAR(255) NOT NULL PRIMARY KEY,
  college_id INT UNSIGNED NOT NULL,
  CONSTRAINT ome_college_alias_fk FOREIGN KEY (college_id) REFERENCES ome_colleges(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ome_department_aliases (
  college_id INT UNSIGNED NOT NULL,
  alias VARCHAR(255) NOT NULL,
  department_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (college_id, alias),
  CONSTRAINT ome_department_alias_pair_fk FOREIGN KEY (college_id, department_id) REFERENCES ome_departments(college_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO ome_colleges (name, kind) VALUES
('College of Agriculture','college'),
('College of Business Administration and Accountancy','college'),
('College of Education','college'),
('College of Engineering','college'),
('College of Fisheries and Aquatic Sciences','college'),
('College of Health Sciences','college'),
('College of Law','college'),
('College of Medicine','college'),
('College of Natural Sciences and Mathematics','college'),
('College of Social Sciences and Humanities','college'),
('Institute of Islamic, Arabic, and International Studies','institute'),
('Office of the Vice Chancellor for Research, Extension, and Innovation','office');

INSERT IGNORE INTO ome_departments (college_id, name, kind)
SELECT c.id, d.name, d.kind FROM ome_colleges c JOIN (
 SELECT 'College of Agriculture' AS college, 'Agricultural Business Management' AS name, 'department' AS kind
 UNION ALL SELECT 'College of Agriculture','Agricultural and Biosystems Engineering','department'
 UNION ALL SELECT 'College of Agriculture','Animal Science','department'
 UNION ALL SELECT 'College of Agriculture','Plant Science','department'
 UNION ALL SELECT 'College of Business Administration and Accountancy','Accountancy','department'
 UNION ALL SELECT 'College of Business Administration and Accountancy','Economics, Management and Marketing','department'
 UNION ALL SELECT 'College of Education','Elementary Education','department'
 UNION ALL SELECT 'College of Education','Physical Education','department'
 UNION ALL SELECT 'College of Education','Secondary Education','department'
 UNION ALL SELECT 'College of Engineering','Civil Engineering','department'
 UNION ALL SELECT 'College of Engineering','Electrical Engineering','department'
 UNION ALL SELECT 'College of Engineering','Electronics and Communications Engineering','department'
 UNION ALL SELECT 'College of Engineering','Engineering Technology','department'
 UNION ALL SELECT 'College of Engineering','Mechanical Engineering','department'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','Aquaculture','department'
 UNION ALL SELECT 'College of Fisheries and Aquatic Sciences','Fish Processing and Marine Biology','department'
 UNION ALL SELECT 'College of Health Sciences','Nursing','department'
 UNION ALL SELECT 'College of Medicine','Basic Sciences','department'
 UNION ALL SELECT 'College of Medicine','Clinical Sciences','department'
 UNION ALL SELECT 'College of Medicine','Community and Allied Services','department'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Biological Sciences and Environmental Studies','department'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Chemistry','department'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Information Technology and Physics','department'
 UNION ALL SELECT 'College of Natural Sciences and Mathematics','Mathematics','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','English','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Filipino','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','History','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Political Science','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Psychology','department'
 UNION ALL SELECT 'College of Social Sciences and Humanities','Sociology','department'
 UNION ALL SELECT 'Institute of Islamic, Arabic, and International Studies','Islamic Studies','department'
 UNION ALL SELECT 'Office of the Vice Chancellor for Research, Extension, and Innovation','Histopathology Laboratory','laboratory'
) d ON c.name = d.college;
