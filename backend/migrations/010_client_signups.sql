-- Self-registration for advertisers: a request waits here until staff approve it, which creates
-- (or links) the advertiser and the client login. Matches migrations-pg/008_client_signups.sql.
CREATE TABLE client_signups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_name VARCHAR(255) NOT NULL,
  contact_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  city VARCHAR(120) NULL,
  business_type VARCHAR(255) NULL,
  message VARCHAR(1000) NULL,
  password_hash VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  review_note VARCHAR(1000) NULL,
  advertiser_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  reviewed_by INT UNSIGNED NULL,
  reviewed_at DATETIME(3) NULL,
  source_ip VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_cs_advertiser FOREIGN KEY (advertiser_id) REFERENCES advertisers (id) ON DELETE SET NULL,
  CONSTRAINT fk_cs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cs_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE INDEX idx_cs_status ON client_signups (status);
CREATE INDEX idx_cs_email ON client_signups (email);
