const env = process.env;

const int = (v, d) => (v === undefined || v === '' ? d : Number.parseInt(v, 10));
const str = (v, d = null) => (v === undefined || v === '' ? d : v);
const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

const DEFAULT_SECRET = 'dev-only-insecure-secret';

export const config = {
  env: env.NODE_ENV || 'development',
  port: int(env.PORT, 4000),
  trustProxy: int(env.TRUST_PROXY, 0),
  corsOrigins: list(env.CORS_ORIGINS),

  jwtSecret: str(env.JWT_SECRET, DEFAULT_SECRET),
  jwtExpiresIn: str(env.JWT_EXPIRES_IN, '12h'),

  // 'mysql' (MySQL 8 / MariaDB, local dev) or 'postgres' (e.g. Render). A postgres:// DATABASE_URL selects postgres.
  dbClient: str(env.DB_CLIENT) ?? (/^postgres(ql)?:\/\//.test(env.DATABASE_URL ?? '') ? 'postgres' : 'mysql'),
  databaseUrl: str(env.DATABASE_URL),

  // MySQL connection (mysql2 options), also used for postgres when DATABASE_URL is empty.
  db: {
    host: str(env.DB_HOST, '127.0.0.1'),
    port: int(env.DB_PORT, 3306),
    user: str(env.DB_USER, 'signage'),
    password: str(env.DB_PASSWORD, ''),
    database: str(env.DB_NAME, 'signage'),
    connectionLimit: int(env.DB_POOL_SIZE, 10),
    // Hosted MySQL (Aiven, etc.) needs TLS. DB_SSL_CA = the provider's CA certificate (PEM; "\n" escapes allowed).
    ...(env.DB_SSL === 'true'
      ? { ssl: { rejectUnauthorized: true, ...(env.DB_SSL_CA ? { ca: env.DB_SSL_CA.replace(/\\n/g, '\n') } : {}) } }
      : {}),
  },

  storage: {
    // 's3' (AWS S3 / MinIO) or 'local' (files on disk, served by this backend — no Docker/AWS needed)
    driver: str(env.STORAGE_DRIVER, 's3'),
    localDir: str(env.LOCAL_STORAGE_DIR, './storage'),
    // Base URL browsers and screens use to reach this backend (local driver only).
    // Empty = use the host of each incoming request, so tablets on the LAN get reachable URLs automatically.
    publicBaseUrl: str(env.PUBLIC_BASE_URL, '').replace(/\/+$/, '') || null,
  },

  s3: {
    region: str(env.S3_REGION, 'us-east-1'),
    bucket: str(env.S3_BUCKET, 'signage-media'),
    endpoint: str(env.S3_ENDPOINT),
    publicEndpoint: str(env.S3_PUBLIC_ENDPOINT),
    forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
  },
  cdnBaseUrl: str(env.CDN_BASE_URL)?.replace(/\/+$/, '') ?? null,
  maxUploadBytes: int(env.MAX_UPLOAD_MB, 500) * 1024 * 1024,

  offlineAfterSec: int(env.OFFLINE_AFTER_SEC, 300),
  jobIntervalSec: int(env.JOB_INTERVAL_SEC, 60),
  heartbeatRetentionDays: int(env.HEARTBEAT_RETENTION_DAYS, 30),
  deviceSettings: {
    heartbeatSec: int(env.HEARTBEAT_SEC, 120),
    commandPollSec: int(env.COMMAND_POLL_SEC, 30),
    manifestPollSec: int(env.MANIFEST_POLL_SEC, 300),
  },

  alerts: {
    telegramBotToken: str(env.TELEGRAM_BOT_TOKEN),
    telegramChatId: str(env.TELEGRAM_CHAT_ID),
    smtpUrl: str(env.SMTP_URL),
    emailTo: str(env.ALERT_EMAIL_TO),
    emailFrom: str(env.ALERT_EMAIL_FROM, 'signage@localhost'),
  },
};

if (!['mysql', 'postgres'].includes(config.dbClient)) {
  throw new Error(`DB_CLIENT must be "mysql" or "postgres", got "${config.dbClient}"`);
}

if (config.env === 'production' && (config.jwtSecret === DEFAULT_SECRET || config.jwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production');
}
