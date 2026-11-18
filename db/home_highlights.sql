-- Homepage highlight figures and Facebook posts (edited by OME administrators from the homepage footer).
-- home_api.php creates this table automatically on first use; run this file only if your database user cannot create tables.
CREATE TABLE IF NOT EXISTS home_highlights (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  content MEDIUMTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
