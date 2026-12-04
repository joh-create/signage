# Backend: Signage Ad Network API

Node 22 + Express + MySQL 8 / MariaDB + local disk or S3. Plain JavaScript (ESM), with no build step.
The same process also serves the **web player** (`/player`) and, once built, the **dashboard** (`/`).
The API contract lives in [../docs/architecture.md](../docs/architecture.md). The OpenAPI spec is in [openapi.yaml](openapi.yaml), and the running server shows it at `/docs`.

## Layout

```
src/
  app.js            Express app factory (routes, auth, error handling)
  server.js         Entry point: HTTP server, maintenance job, graceful shutdown
  config.js         All environment variables
  db.js             mysql2 pool + query helpers (UTC everywhere)
  storage.js        Media storage: local disk (signed /files URLs) or S3 (presigned PUT/GET, CDN URLs)
  alerts.js         Telegram + SMTP alerts
  mappers.js        DB row -> API object
  middleware/       adminAuth, deviceAuth, rateLimit, errors
  routes/           One file per resource (device.js = Device API)
  services/         Pure logic, unit-tested (manifest, pairing, runRules, campaigns, reports, csv, commands, offline)
  data/             DB-backed helpers (manifest loading + ad targeting, command delivery, device liveness)
  lib/requestContext.js  Per-request base URL, so media URLs work from whatever host a tablet used
  jobs/             Maintenance job: offline detection, command expiry, retention
migrations/         Plain SQL, applied in order by scripts/migrate.js
public/player/      Web player (index.html, player.js) + rotation.js (loop builder shared with tests/fake device)
scripts/            migrate.js, seed.js, fake-device.js
test/               node:test unit tests (no DB needed)
```

## Quick start (Docker)

From the repo root:

```bash
docker compose up --build
```

This starts MySQL, MinIO (an S3-compatible store, with the bucket created automatically) and the API. On every start it runs the migrations and the seed first.

| What | Where |
|---|---|
| API | http://localhost:4000/api/v1 |
| Swagger UI | http://localhost:4000/docs |
| MinIO console | http://localhost:9001 (`minioadmin` / `minioadmin`) |
| Admin login | `admin@example.com` / `admin12345` |

When testing with real screens on your LAN, they must be able to download media from MinIO. Run with your LAN IP:

```bash
PUBLIC_S3_ENDPOINT=http://192.168.1.50:9000 docker compose up --build
```

## Local development without Docker

**Easiest (Windows):** from the repo root run `powershell -ExecutionPolicy Bypass -File .un.ps1`. It starts a
dedicated MariaDB instance, builds the dashboard if needed, migrates, seeds and runs the API (see the root README).

Manual setup needs only **Node 22+** and **MySQL 8 or MariaDB 10.6+** (Windows: MySQL Installer, or `winget install Oracle.MySQL`).
With `STORAGE_DRIVER=local` (the `.env.example` default) media is stored in `./storage` and served by the
backend through signed, expiring `/files/...` URLs — no S3 or MinIO required.

```sql
-- once, in the MySQL shell as root
CREATE DATABASE signage CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'signage'@'localhost' IDENTIFIED BY 'signage';
GRANT ALL ON signage.* TO 'signage'@'localhost';
```

```bash
cd backend
cp .env.example .env
npm install
npm run migrate
npm run seed
npm start                         # http://localhost:4000 (npm run dev = auto-restart on file change)
```

`npm run dev` uses `node --watch`; inside a OneDrive/Dropbox folder the sync client touches files and restarts the
server constantly, so use `npm start` there.

Media URLs are built from the host each client connected with (leave `PUBLIC_BASE_URL` empty), so a tablet that opens
`http://192.168.x.x:4000/player` automatically gets `http://192.168.x.x:4000/files/...` links.

Switch to S3 later by setting `STORAGE_DRIVER=s3` plus the `S3_*` / AWS variables — nothing else changes.

## Tests

```bash
npm test
```

The unit tests use Node's built-in test runner and need no database. They cover the ad rotation (time windows, midnight and Sunday→Monday wrap, dates, frequency spreading, priority order, no back-to-back repeats), the manifest builder (run rules, campaign date intersection, versioning), pairing codes, local storage signing, report SQL and CSV encoding, command redelivery and expiry, and offline detection.

## Simulate a screen

```bash
npm run fake-device          # uses PORT from .env; or API_URL=http://host:port/api/v1 npm run fake-device
```

The simulator prints a pairing code; claim it in the dashboard under Screens → Pair screen. After that it fetches the manifest, prints the loop it would play, simulates playback (10x speed), sends heartbeats, uploads play logs and executes commands. It stores its state in `.fake-device.json`; delete that file to start over as a new device.

## Environment variables

See [.env.example](.env.example). Key ones:

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | Required in production, at least 32 random chars |
| `CORS_ORIGINS` | Comma-separated dashboard origins (empty = allow all) |
| `DB_*` | MySQL connection |
| `S3_BUCKET`, `S3_REGION` | Media bucket |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` / `S3_FORCE_PATH_STYLE` | MinIO or other S3-compatible store. Leave empty on AWS. |
| `STORAGE_DRIVER` | `local` (disk, default in .env.example) or `s3` |
| `LOCAL_STORAGE_DIR` | Where local media lives (default `./storage`) |
| `PUBLIC_BASE_URL` | Leave empty (URLs follow the request host). Set only behind a proxy, e.g. `https://signage.example.com` |
| `DASHBOARD_DIST` | Folder of the built dashboard to serve at `/` (default `../dashboard/dist`) |
| `CDN_BASE_URL` | CloudFront domain for media downloads (optional) |
| `MAX_UPLOAD_MB` | Upload limit (default 500) |
| `OFFLINE_AFTER_SEC` | Offline threshold (default 300) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts |
| `SMTP_URL`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM` | Email alerts |
| `TRUST_PROXY` | Set to `1` behind an ALB or nginx, so rate limiting sees real client IPs |

## How it works

- **Uploads:** the dashboard calls `POST /ads/upload-url`, PUTs the file straight to S3, then calls `POST /ads/:id/complete`. The server streams the object once to compute its SHA-256 and size, then marks the ad `ready`.
- **Run rules:** each ad has its own rules (`run`: live/paused, screens — all, groups or specific screens — dates, days, hours, priority 1–10, plays per loop 1–10). New uploads go live on all screens.
- **Manifest:** built per device from the ads that target it (all screens, its group, or it directly), with campaign dates intersected. Its `version` is a SHA-256 of the content and does not depend on the signed URLs, so the device gets a `304` when nothing has changed. Players build the loop themselves with `public/player/rotation.js` (smooth weighted round-robin; see docs/architecture.md "Ad rotation").
- **Commands:** delivered by polling (`GET /device/commands` every 30 s) and in heartbeat responses. A command that was sent but never acknowledged is redelivered after 10 minutes and expires after 24 hours.
- **Offline alerts:** the maintenance job runs every 60 s. A device is marked offline after `OFFLINE_AFTER_SEC` without contact and an alert is sent. Its next contact sends a "back online" alert. The same job prunes heartbeats older than 30 days, unclaimed registrations and abandoned uploads.
- **Run a single API instance.** The maintenance job and the rate limiter live in memory. To scale out, move the job to one dedicated instance.

## Deploying to AWS

1. **RDS MySQL 8.x:** create a database and a user, and allow inbound access from the API's security group.
2. **S3 bucket** (private, block all public access). Add a CORS rule so the dashboard can PUT uploads directly:

   ```json
   [
     {
       "AllowedOrigins": ["https://dashboard.example.com"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

   Give the API's IAM role `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on `arn:aws:s3:::<bucket>/*`.
3. **CloudFront (recommended for media):** create a distribution with the bucket as origin, using Origin Access Control, and set `CDN_BASE_URL=https://dxxxx.cloudfront.net`. Object keys are random UUIDs and are not listed anywhere.
   - Without CloudFront, screens get presigned S3 URLs valid for 24 h. If the API runs with temporary role credentials (ECS or EC2), a presigned URL expires when those credentials do, often after 1 to 6 hours. That is fine, because screens re-fetch the manifest, but CloudFront avoids the issue entirely.
4. **API:** build the Docker image (`backend/Dockerfile`) and run it on ECS Fargate, App Runner or EC2 behind an ALB with HTTPS. Set `NODE_ENV=production`, `TRUST_PROXY=1` and the variables above, and do not set the AWS keys (use the task role). Run `node scripts/migrate.js` (and `node scripts/seed.js` once) as a one-off task before starting the service.
5. **Health check:** `GET /healthz`. It returns 200 when the database is reachable.
