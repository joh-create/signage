-- Per-screen sound on/off (sent to players in manifest.settings.sound).
ALTER TABLE devices ADD COLUMN sound_enabled TINYINT(1) NOT NULL DEFAULT 1;
