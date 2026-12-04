-- Media/APK/screenshot bytes for STORAGE_DRIVER=database (matches migrations/004_stored_files.sql).
CREATE TABLE stored_files (
  file_key VARCHAR(512) PRIMARY KEY,
  content_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);
