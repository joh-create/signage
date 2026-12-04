-- v2: run rules live on each ad; playlists and schedules are removed (docs/architecture.md "Ad rotation").
-- Works on MySQL 8 and MariaDB 10.6+.

ALTER TABLE ads
  ADD COLUMN active TINYINT(1) NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN priority TINYINT UNSIGNED NOT NULL DEFAULT 5 AFTER active,
  ADD COLUMN plays_per_loop TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER priority,
  ADD COLUMN run_start_date DATE NULL AFTER plays_per_loop,
  ADD COLUMN run_end_date DATE NULL AFTER run_start_date,
  ADD COLUMN days_mask TINYINT UNSIGNED NOT NULL DEFAULT 127 AFTER run_end_date,
  ADD COLUMN start_time TIME NULL AFTER days_mask,
  ADD COLUMN end_time TIME NULL AFTER start_time,
  ADD COLUMN target_all TINYINT(1) NOT NULL DEFAULT 1 AFTER end_time;

-- Exactly one of group_id / device_id per row (enforced in the application).
CREATE TABLE ad_targets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ad_id INT UNSIGNED NOT NULL,
  group_id INT UNSIGNED NULL,
  device_id INT UNSIGNED NULL,
  UNIQUE KEY uq_ad_targets (ad_id, group_id, device_id),
  KEY idx_ad_targets_group (group_id),
  KEY idx_ad_targets_device (device_id),
  CONSTRAINT fk_ad_targets_ad FOREIGN KEY (ad_id) REFERENCES ads (id) ON DELETE CASCADE,
  CONSTRAINT fk_ad_targets_group FOREIGN KEY (group_id) REFERENCES device_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_ad_targets_device FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE devices DROP FOREIGN KEY fk_devices_playlist;
ALTER TABLE devices DROP COLUMN default_playlist_id;
ALTER TABLE device_groups DROP FOREIGN KEY fk_groups_playlist;
ALTER TABLE device_groups DROP COLUMN default_playlist_id;

DROP TABLE schedules;
DROP TABLE playlist_items;
DROP TABLE playlists;

-- play_logs had no FK on playlist_id; the column is no longer used.
ALTER TABLE play_logs DROP COLUMN playlist_id;
