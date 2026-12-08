-- Ads can target a whole venue (every screen there, now and later). Exactly one of group_id /
-- device_id / venue_id per row (enforced in the application). Matches migrations-pg/010_ad_venue_targets.sql.
ALTER TABLE ad_targets ADD COLUMN venue_id INT UNSIGNED NULL;
ALTER TABLE ad_targets ADD KEY idx_ad_targets_venue (venue_id);
ALTER TABLE ad_targets ADD CONSTRAINT fk_ad_targets_venue FOREIGN KEY (venue_id) REFERENCES venues (id) ON DELETE CASCADE;
-- New unique key first: the ad_id foreign key needs an index that starts with ad_id at all times.
ALTER TABLE ad_targets ADD UNIQUE KEY uq_ad_targets_v (ad_id, group_id, device_id, venue_id);
ALTER TABLE ad_targets DROP INDEX uq_ad_targets;
