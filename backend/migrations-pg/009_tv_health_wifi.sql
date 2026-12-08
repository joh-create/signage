-- TV health + remote Wi-Fi: networks the TV can see and its IP (reported in heartbeats), and an hourly
-- tally of how long each screen was reachable. Matches migrations/011_tv_health_wifi.sql.
ALTER TABLE devices ADD COLUMN ip_address VARCHAR(45) NULL;
ALTER TABLE devices ADD COLUMN wifi_scan TEXT NULL;

CREATE TABLE device_online_hours (
  device_id INTEGER NOT NULL,
  hour_start TIMESTAMP(3) NOT NULL,
  online_sec INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, hour_start)
);

-- Remote Wi-Fi change command.
ALTER TABLE commands DROP CONSTRAINT commands_type_check;
ALTER TABLE commands ADD CONSTRAINT commands_type_check
  CHECK (type IN ('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi'));
