-- Ads can target a whole venue (every screen there, now and later). Exactly one of group_id /
-- device_id / venue_id per row (enforced in the application). Matches migrations/012_ad_venue_targets.sql.
ALTER TABLE ad_targets ADD COLUMN venue_id INTEGER NULL REFERENCES venues (id) ON DELETE CASCADE;
CREATE INDEX idx_ad_targets_venue ON ad_targets (venue_id);
ALTER TABLE ad_targets DROP CONSTRAINT uq_ad_targets;
ALTER TABLE ad_targets ADD CONSTRAINT uq_ad_targets UNIQUE (ad_id, group_id, device_id, venue_id);
