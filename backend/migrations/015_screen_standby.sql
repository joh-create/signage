-- Remote screen on/off (standby) commands and the state the TV reports.
ALTER TABLE commands MODIFY COLUMN type
  ENUM('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi','scan_wifi','screen_on','screen_off') NOT NULL;
ALTER TABLE devices ADD COLUMN standby TINYINT(1) NULL;
