-- On-demand Wi-Fi scan command (dashboard "Scan now").
ALTER TABLE commands DROP CONSTRAINT commands_type_check;
ALTER TABLE commands ADD CONSTRAINT commands_type_check
  CHECK (type IN ('refresh_playlist','restart_app','reboot','clear_cache','screenshot','update_app','set_server_url','set_wifi','scan_wifi'));
