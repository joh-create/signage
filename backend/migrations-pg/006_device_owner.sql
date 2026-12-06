-- Whether the player app is Android device owner (can reboot itself): 1/0 as reported by the player,
-- NULL = not reported yet (older app). Matches migrations/008_device_owner.sql.
ALTER TABLE devices ADD COLUMN device_owner SMALLINT NULL;
-- Screens that already refused a reboot for lack of device owner (older apps don't report it).
UPDATE devices SET device_owner = 0 WHERE id IN (
  SELECT device_id FROM commands WHERE type = 'reboot' AND status = 'failed' AND result::text LIKE '%device owner%'
);
