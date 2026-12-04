-- Initial schema. All DATETIME values are UTC (sessions use time_zone '+00:00').

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role ENUM('admin','viewer') NOT NULL DEFAULT 'admin',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE venues (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  address VARCHAR(500) NULL,
  city VARCHAR(255) NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE advertisers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  contact_name VARCHAR(255) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(64) NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE campaigns (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  advertiser_id INT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('active','paused','ended') NOT NULL DEFAULT 'active',
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_campaigns_advertiser (advertiser_id),
  CONSTRAINT fk_campaigns_advertiser FOREIGN KEY (advertiser_id) REFERENCES advertisers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE playlists (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description VARCHAR(1000) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE device_groups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  default_playlist_id INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_device_groups_name (name),
  CONSTRAINT fk_groups_playlist FOREIGN KEY (default_playlist_id) REFERENCES playlists (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ads (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  type ENUM('video','image') NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  sha256 CHAR(64) NULL,
  s3_key VARCHAR(512) NOT NULL,
  duration_ms INT UNSIGNED NULL,
  width INT UNSIGNED NULL,
  height INT UNSIGNED NULL,
  default_duration_ms INT UNSIGNED NOT NULL DEFAULT 10000,
  advertiser_id INT UNSIGNED NULL,
  campaign_id INT UNSIGNED NULL,
  status ENUM('uploading','ready','archived') NOT NULL DEFAULT 'uploading',
  uploaded_by INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ads_s3_key (s3_key),
  KEY idx_ads_status (status),
  KEY idx_ads_advertiser (advertiser_id),
  KEY idx_ads_campaign (campaign_id),
  CONSTRAINT fk_ads_advertiser FOREIGN KEY (advertiser_id) REFERENCES advertisers (id),
  CONSTRAINT fk_ads_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns (id),
  CONSTRAINT fk_ads_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tags (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_tags_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ad_tags (
  ad_id INT UNSIGNED NOT NULL,
  tag_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (ad_id, tag_id),
  KEY idx_ad_tags_tag (tag_id),
  CONSTRAINT fk_ad_tags_ad FOREIGN KEY (ad_id) REFERENCES ads (id) ON DELETE CASCADE,
  CONSTRAINT fk_ad_tags_tag FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE playlist_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  playlist_id INT UNSIGNED NOT NULL,
  ad_id INT UNSIGNED NOT NULL,
  position INT UNSIGNED NOT NULL,
  duration_ms INT UNSIGNED NULL,
  UNIQUE KEY uq_playlist_items_pos (playlist_id, position),
  KEY idx_playlist_items_ad (ad_id),
  CONSTRAINT fk_items_playlist FOREIGN KEY (playlist_id) REFERENCES playlists (id) ON DELETE CASCADE,
  CONSTRAINT fk_items_ad FOREIGN KEY (ad_id) REFERENCES ads (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE devices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  hardware_id VARCHAR(128) NOT NULL,
  status ENUM('pending','active','disabled') NOT NULL DEFAULT 'pending',
  venue_id INT UNSIGNED NULL,
  group_id INT UNSIGNED NULL,
  default_playlist_id INT UNSIGNED NULL,
  pairing_code CHAR(6) NULL,
  pairing_expires_at DATETIME(3) NULL,
  registration_secret_hash CHAR(64) NULL,
  token_hash CHAR(64) NULL,
  token_issued_at DATETIME(3) NULL,
  claimed_at DATETIME(3) NULL,
  model VARCHAR(128) NULL,
  os_version VARCHAR(64) NULL,
  app_version VARCHAR(64) NULL,
  online TINYINT(1) NOT NULL DEFAULT 0,
  last_seen_at DATETIME(3) NULL,
  current_ad_id INT UNSIGNED NULL,
  uptime_sec INT UNSIGNED NULL,
  free_storage_mb INT UNSIGNED NULL,
  total_storage_mb INT UNSIGNED NULL,
  wifi_ssid VARCHAR(64) NULL,
  wifi_rssi SMALLINT NULL,
  last_error VARCHAR(2000) NULL,
  last_manifest_version CHAR(64) NULL,
  screenshot_key VARCHAR(512) NULL,
  screenshot_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_devices_hardware_id (hardware_id),
  UNIQUE KEY uq_devices_pairing_code (pairing_code),
  UNIQUE KEY uq_devices_registration_secret (registration_secret_hash),
  UNIQUE KEY uq_devices_token_hash (token_hash),
  KEY idx_devices_venue (venue_id),
  KEY idx_devices_group (group_id),
  KEY idx_devices_liveness (status, online, last_seen_at),
  CONSTRAINT fk_devices_venue FOREIGN KEY (venue_id) REFERENCES venues (id),
  CONSTRAINT fk_devices_group FOREIGN KEY (group_id) REFERENCES device_groups (id) ON DELETE SET NULL,
  CONSTRAINT fk_devices_playlist FOREIGN KEY (default_playlist_id) REFERENCES playlists (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exactly one of device_id / group_id is enforced in the application
-- (MySQL disallows CHECK constraints on columns with FK referential actions).
CREATE TABLE schedules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  playlist_id INT UNSIGNED NOT NULL,
  device_id INT UNSIGNED NULL,
  group_id INT UNSIGNED NULL,
  days_mask TINYINT UNSIGNED NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  priority INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_schedules_device (device_id),
  KEY idx_schedules_group (group_id),
  KEY idx_schedules_playlist (playlist_id),
  CONSTRAINT fk_schedules_playlist FOREIGN KEY (playlist_id) REFERENCES playlists (id),
  CONSTRAINT fk_schedules_device FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_schedules_group FOREIGN KEY (group_id) REFERENCES device_groups (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- No FKs: proof-of-play history must survive device/playlist deletion.
CREATE TABLE play_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id INT UNSIGNED NOT NULL,
  ad_id INT UNSIGNED NOT NULL,
  playlist_id INT UNSIGNED NULL,
  client_log_id CHAR(36) NOT NULL,
  started_at DATETIME(3) NOT NULL,
  duration_ms INT UNSIGNED NOT NULL,
  completed TINYINT(1) NOT NULL DEFAULT 1,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_play_logs_client (device_id, client_log_id),
  KEY idx_play_logs_started_ad (started_at, ad_id),
  KEY idx_play_logs_device_started (device_id, started_at),
  KEY idx_play_logs_ad_started (ad_id, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE heartbeats (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id INT UNSIGNED NOT NULL,
  received_at DATETIME(3) NOT NULL,
  app_version VARCHAR(64) NULL,
  uptime_sec INT UNSIGNED NULL,
  free_storage_mb INT UNSIGNED NULL,
  total_storage_mb INT UNSIGNED NULL,
  current_ad_id INT UNSIGNED NULL,
  wifi_ssid VARCHAR(64) NULL,
  wifi_rssi SMALLINT NULL,
  last_error VARCHAR(2000) NULL,
  KEY idx_heartbeats_device (device_id, received_at),
  KEY idx_heartbeats_received (received_at),
  CONSTRAINT fk_heartbeats_device FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE commands (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id INT UNSIGNED NOT NULL,
  type ENUM('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app') NOT NULL,
  payload JSON NULL,
  status ENUM('pending','sent','done','failed','expired') NOT NULL DEFAULT 'pending',
  result JSON NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at DATETIME(3) NULL,
  completed_at DATETIME(3) NULL,
  KEY idx_commands_device_status (device_id, status),
  KEY idx_commands_status_created (status, created_at),
  CONSTRAINT fk_commands_device FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_commands_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE app_releases (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  version_code INT UNSIGNED NOT NULL,
  version_name VARCHAR(64) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  sha256 CHAR(64) NULL,
  s3_key VARCHAR(512) NOT NULL,
  notes TEXT NULL,
  status ENUM('uploading','ready') NOT NULL DEFAULT 'uploading',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_app_releases_version (version_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
