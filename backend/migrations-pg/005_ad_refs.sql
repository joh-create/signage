-- Company-branded ad references (ELB-ACME-007). Matches migrations/007_ad_refs.sql.
-- Codes and references for existing rows are filled in by the server at startup (services/adRefs.js).
ALTER TABLE advertisers ADD COLUMN code VARCHAR(10) NULL;
ALTER TABLE advertisers ADD COLUMN ad_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE advertisers ADD CONSTRAINT uq_advertisers_code UNIQUE (code);
ALTER TABLE ads ADD COLUMN ref_code VARCHAR(32) NULL;
ALTER TABLE ads ADD CONSTRAINT uq_ads_ref_code UNIQUE (ref_code);
