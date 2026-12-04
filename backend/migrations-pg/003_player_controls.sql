-- Player controls from the dashboard (matches migrations/005_player_controls.sql):
-- global settings (exit PIN, auto-update, sync timings), per-screen volume, set_server_url command.
CREATE TABLE app_settings (
  name VARCHAR(64) PRIMARY KEY,
  value VARCHAR(1000) NULL
);

-- 0-100 % of the TV's media volume; NULL = leave the TV's volume alone.
ALTER TABLE devices ADD COLUMN volume SMALLINT NULL CHECK (volume BETWEEN 0 AND 100);

ALTER TABLE commands DROP CONSTRAINT commands_type_check;
ALTER TABLE commands ADD CONSTRAINT commands_type_check
  CHECK (type IN ('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url'));
