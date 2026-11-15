-- Run once in the existing OME database before creating viewer accounts.
-- Existing administrator and user accounts retain their current permissions.
ALTER TABLE ome_users MODIFY role ENUM('admin','user','viewer') NOT NULL;
