-- Back up the OME database first. Existing result values are not modified.
-- NULL distinguishes an unavailable result from a recorded zero.
ALTER TABLE licensure_results
  MODIFY passers INT NULL DEFAULT NULL,
  MODIFY takers INT NULL DEFAULT NULL,
  MODIFY rate DECIMAL(5,2) NULL DEFAULT NULL;

-- Adds an administrator-only record of future changes.
CREATE TABLE IF NOT EXISTS licensure_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id INT UNSIGNED NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  action_name VARCHAR(40) NOT NULL,
  target_id INT NOT NULL,
  details_json MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY licensure_audit_created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
