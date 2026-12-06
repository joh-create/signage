-- Company-branded ad references (ELB-ACME-007). Matches migrations-pg/005_ad_refs.sql.
-- Codes and references for existing rows are filled in by the server at startup (services/adRefs.js).
ALTER TABLE advertisers ADD COLUMN code VARCHAR(10) NULL;
ALTER TABLE advertisers ADD COLUMN ad_seq INT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE advertisers ADD UNIQUE KEY uq_advertisers_code (code);
ALTER TABLE ads ADD COLUMN ref_code VARCHAR(32) NULL;
ALTER TABLE ads ADD UNIQUE KEY uq_ads_ref_code (ref_code);
