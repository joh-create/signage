-- Client portal: advertiser logins and ad review/approval. Matches migrations-pg/007_client_portal.sql.

-- A 'client' user belongs to exactly one advertiser (staff users leave this NULL).
ALTER TABLE users ADD COLUMN advertiser_id INT UNSIGNED NULL;
ALTER TABLE users ADD CONSTRAINT fk_users_advertiser FOREIGN KEY (advertiser_id) REFERENCES advertisers (id) ON DELETE CASCADE;

-- Ads uploaded by clients wait for review; staff uploads (and all existing ads) are approved.
-- Only approved ads are sent to screens.
ALTER TABLE ads ADD COLUMN review_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE ads ADD COLUMN review_note VARCHAR(1000) NULL;
ALTER TABLE ads ADD COLUMN client_note VARCHAR(1000) NULL;
ALTER TABLE ads ADD COLUMN reviewed_by INT UNSIGNED NULL;
ALTER TABLE ads ADD COLUMN reviewed_at DATETIME(3) NULL;
ALTER TABLE ads ADD CONSTRAINT fk_ads_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX idx_ads_review ON ads (review_status);
