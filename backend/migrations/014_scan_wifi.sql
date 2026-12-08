-- On-demand Wi-Fi scan command (dashboard "Scan now").
ALTER TABLE commands MODIFY COLUMN type
  ENUM('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi','scan_wifi') NOT NULL;
