-- Media/APK/screenshot bytes for STORAGE_DRIVER=database (matches migrations-pg/002_stored_files.sql).
-- Large files also need max_allowed_packet above MAX_UPLOAD_MB on the MySQL/MariaDB server.
CREATE TABLE stored_files (
  file_key VARCHAR(512) NOT NULL PRIMARY KEY,
  content_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  content LONGBLOB NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
