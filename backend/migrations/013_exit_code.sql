-- One-time admin access code per screen (replaces the shared exit PIN). Shown to admins in the dashboard,
-- verified on the TV against a hash in the manifest, rotated automatically after each use.
-- Matches migrations-pg/011_exit_code.sql.
ALTER TABLE devices ADD COLUMN exit_code CHAR(6) NULL;
