-- Client portal: advertiser logins and ad review/approval. Matches migrations/009_client_portal.sql.

-- A 'client' user belongs to exactly one advertiser (staff users leave this NULL).
ALTER TABLE users ADD COLUMN advertiser_id INTEGER NULL REFERENCES advertisers (id) ON DELETE CASCADE;
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin','manager','agent','viewer','client'));

-- Ads uploaded by clients wait for review; staff uploads (and all existing ads) are approved.
-- Only approved ads are sent to screens.
ALTER TABLE ads ADD COLUMN review_status VARCHAR(16) NOT NULL DEFAULT 'approved'
  CHECK (review_status IN ('pending','approved','rejected'));
ALTER TABLE ads ADD COLUMN review_note VARCHAR(1000) NULL;
ALTER TABLE ads ADD COLUMN client_note VARCHAR(1000) NULL;
ALTER TABLE ads ADD COLUMN reviewed_by INTEGER NULL REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE ads ADD COLUMN reviewed_at TIMESTAMP(3) NULL;
CREATE INDEX idx_ads_review ON ads (review_status);
