-- Player controls from the dashboard (matches migrations-pg/003_player_controls.sql):
-- global settings (exit PIN, auto-update, sync timings), per-screen volume, set_server_url command.
CREATE TABLE app_settings (
  name VARCHAR(64) NOT NULL PRIMARY KEY,
  value VARCHAR(1000) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 0-100 % of the TV's media volume; NULL = leave the TV's volume alone.
ALTER TABLE devices ADD COLUMN volume TINYINT UNSIGNED NULL;

ALTER TABLE commands MODIFY COLUMN type
  ENUM('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url') NOT NULL;
