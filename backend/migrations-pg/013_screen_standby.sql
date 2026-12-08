-- Remote screen on/off (standby) commands and the state the TV reports.
ALTER TABLE commands DROP CONSTRAINT commands_type_check;
ALTER TABLE commands ADD CONSTRAINT commands_type_check
  CHECK (type IN ('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi','scan_wifi','screen_on','screen_off'));
ALTER TABLE devices ADD COLUMN standby SMALLINT NULL;
