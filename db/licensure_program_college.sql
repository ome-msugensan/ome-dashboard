-- Run in the existing OME database. Existing programs remain unchanged.
-- Safe to run again if the college column already exists.
SET @ome_lic_college_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'licensure_programs' AND COLUMN_NAME = 'college');
SET @ome_lic_college_sql = IF(@ome_lic_college_exists = 0, 'ALTER TABLE licensure_programs ADD COLUMN college varchar(255) DEFAULT NULL', 'SELECT 1');
PREPARE ome_lic_college_stmt FROM @ome_lic_college_sql;
EXECUTE ome_lic_college_stmt;
DEALLOCATE PREPARE ome_lic_college_stmt;
