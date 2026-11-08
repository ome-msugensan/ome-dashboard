-- Import into the existing OME database. Contains individual performance information.
CREATE TABLE IF NOT EXISTS ter_periods (
 id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 school_year VARCHAR(20) NOT NULL,
 semester VARCHAR(40) NOT NULL,
 UNIQUE KEY ter_period_unique (school_year, semester)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ter_questions (
 question_number TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 question_text VARCHAR(500) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ter_faculty_records (
 id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 period_id INT UNSIGNED NOT NULL,
 first_name VARCHAR(150) NOT NULL,
 last_name VARCHAR(150) NOT NULL,
 college VARCHAR(180) NOT NULL,
 department VARCHAR(180) NOT NULL,
 scores_json TEXT NOT NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY ter_record_unique (period_id, last_name, first_name, college, department),
 CONSTRAINT ter_record_period_fk FOREIGN KEY (period_id) REFERENCES ter_periods(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
