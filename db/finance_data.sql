-- Financial Performance: fiscal years added or corrected in Manage Data.
-- Import once in phpMyAdmin. Until then the Finance pages show the built-in report figures.
CREATE TABLE IF NOT EXISTS finance_years (
  fiscal_year SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
  content MEDIUMTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
