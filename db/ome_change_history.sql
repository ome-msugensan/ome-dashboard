-- Additive migration for an existing OME database. Safe to run again.
CREATE TABLE IF NOT EXISTS ome_change_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    module VARCHAR(40) NOT NULL,
    action_name VARCHAR(40) NOT NULL,
    record_ref VARCHAR(64) NOT NULL DEFAULT '',
    actor_id INT UNSIGNED NOT NULL,
    actor_name VARCHAR(150) NOT NULL,
    created_at DATETIME NOT NULL,
    KEY ome_change_module_id (module, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS infrastructure_report_trash (
    report_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    period CHAR(7) NOT NULL,
    snapshot MEDIUMTEXT NOT NULL,
    deleted_at DATETIME NOT NULL,
    KEY infrastructure_trash_date (deleted_at, report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
