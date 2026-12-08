-- TV health + remote Wi-Fi: networks the TV can see and its IP (reported in heartbeats), and an hourly
-- tally of how long each screen was reachable. Matches migrations-pg/009_tv_health_wifi.sql.
ALTER TABLE devices ADD COLUMN ip_address VARCHAR(45) NULL;
ALTER TABLE devices ADD COLUMN wifi_scan TEXT NULL;

CREATE TABLE device_online_hours (
  device_id INT UNSIGNED NOT NULL,
  hour_start DATETIME(3) NOT NULL,
  online_sec INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, hour_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Remote Wi-Fi change command.
ALTER TABLE commands MODIFY COLUMN type
  ENUM('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi') NOT NULL;
