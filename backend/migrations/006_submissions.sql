-- Self-serve ad submissions (QR lead capture) + team roles by location.
-- Matches migrations-pg/004_submissions.sql.

-- Per-screen public submission token (the QR target) and an on/off switch.
ALTER TABLE devices ADD COLUMN submission_token VARCHAR(64) NULL;
ALTER TABLE devices ADD COLUMN submission_enabled TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE devices ADD UNIQUE KEY uq_devices_submission_token (submission_token);

-- Roles: admin (everything), manager (their venues), agent (their venues / assigned tickets),
-- viewer (legacy read-only). Widen the column so all four fit.
ALTER TABLE users MODIFY COLUMN role VARCHAR(16) NOT NULL DEFAULT 'agent';

-- Which venues (locations) a manager/agent covers. Admins see everything regardless.
CREATE TABLE user_venues (
  user_id INT UNSIGNED NOT NULL,
  venue_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, venue_id),
  CONSTRAINT fk_uv_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_uv_venue FOREIGN KEY (venue_id) REFERENCES venues (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Trial ad: plays once on its target screen, then auto-archives.
ALTER TABLE ads ADD COLUMN one_shot TINYINT(1) NOT NULL DEFAULT 0;

-- Leads captured from the public QR form (one per scan + upload).
CREATE TABLE submissions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id INT UNSIGNED NOT NULL,
  venue_id INT UNSIGNED NULL,
  contact_name VARCHAR(255) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(255) NULL,
  company_name VARCHAR(255) NULL,
  business_type VARCHAR(255) NULL,
  creative_type ENUM('image','video') NULL,
  mime_type VARCHAR(100) NULL,
  s3_key VARCHAR(512) NULL,
  size_bytes BIGINT UNSIGNED NULL,
  sha256 CHAR(64) NULL,
  duration_ms INT UNSIGNED NULL,
  status ENUM('uploading','new','assigned','approved','rejected','played','expired') NOT NULL DEFAULT 'uploading',
  assigned_to INT UNSIGNED NULL,
  ad_id INT UNSIGNED NULL,
  note TEXT NULL,
  source_ip VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  approved_at DATETIME(3) NULL,
  played_at DATETIME(3) NULL,
  CONSTRAINT fk_sub_device FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_venue FOREIGN KEY (venue_id) REFERENCES venues (id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_user FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_ad FOREIGN KEY (ad_id) REFERENCES ads (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE INDEX idx_sub_status ON submissions (status);
CREATE INDEX idx_sub_device ON submissions (device_id);
CREATE INDEX idx_sub_venue ON submissions (venue_id);
CREATE INDEX idx_sub_assigned ON submissions (assigned_to);

-- Ticket activity log (assigned, approved, note added, ...).
CREATE TABLE submission_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  submission_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  type VARCHAR(32) NOT NULL,
  detail VARCHAR(1000) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_se_sub FOREIGN KEY (submission_id) REFERENCES submissions (id) ON DELETE CASCADE,
  CONSTRAINT fk_se_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE INDEX idx_se_sub ON submission_events (submission_id);
