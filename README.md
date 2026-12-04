# Ads Signage Network

Self-hosted digital signage: locked-down Android screens that play only your ads, managed from a web dashboard.

| Folder | What | Stack |
|---|---|---|
| [backend/](backend/) | REST API, offline alerts, reports; also serves the dashboard and the web player | Node 22, Express, MySQL 8 / MariaDB, local disk or S3 |
| [dashboard/](dashboard/) | Admin web app | React + TypeScript + Vite |
| [android-player/](android-player/) | Kiosk player app | Kotlin, Media3 ExoPlayer, Device Owner |
| [docs/](docs/) | [Architecture & API contract](docs/architecture.md), [Device provisioning](docs/provisioning.md) | |

## How it works (short)

1. A screen (Android app, or the web player in any browser) shows a 6-character pairing code.
2. You enter the code in the dashboard → the screen gets a device token.
3. You upload an ad. It goes live on all screens immediately. Optionally set its **run rules**: which screens
   (all / groups / specific screens), dates, days and hours, **priority 1–10** and **plays per loop 1–10**.
4. Each screen downloads the ads that target it, caches and verifies them, and builds its own loop: every ad plays
   *plays-per-loop* times, spread evenly, higher priority first, never the same ad twice in a row when avoidable.
   It works offline.
5. Screens poll for commands every 30 s, send a heartbeat every 2 min, and upload proof-of-play logs in batches.
6. The backend marks screens offline after 5 min without a heartbeat and alerts via Telegram / email.

## Run (Windows, no Docker)

Needs Node 22 and MariaDB (or MySQL 8). From this folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1            # add -Rebuild after dashboard changes
```

It starts the database (a dedicated MariaDB instance, created on first run), builds the dashboard if needed,
migrates + seeds, and starts the API. Everything is on one port (default from `backend/.env`, e.g. 4150):

| What | URL |
|---|---|
| Dashboard | `http://localhost:4150` (login from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`) |
| Web player | `http://<your-PC-LAN-IP>:4150/player` |
| API docs | `http://localhost:4150/docs` |
| Simulated screen | `cd backend; npm run fake-device` |

Ctrl+C stops the API; the database keeps running in the background and is reused next time.

## Test on any tablet

1. Tablet and PC on the **same Wi-Fi**. `run.ps1` prints the exact address, e.g. **http://192.168.1.21:4150/player**.
2. Open it in the tablet's browser (Chrome on Android, Safari on iPad) and tap **Tap to start** (full screen + keeps the
   screen awake).
3. A pairing code appears → in the dashboard go to **Screens → Pair screen** and enter it.
4. Within ~30 s the tablet starts playing every live ad that targets it. Change an ad's priority, frequency or
   hours in the dashboard and the tablet picks it up on its next poll.
5. Tap the **top-left corner 5 times** for a status panel (current loop, last sync, unpair).

If the tablet can't reach the PC, Windows Firewall is blocking the port. Allow it once from an **admin** PowerShell:

```powershell
netsh advfirewall firewall add rule name="Signage 4150" dir=in action=allow protocol=TCP localport=4150 profile=private
```

(Also make sure the Wi-Fi network is set to *Private* in Windows settings.) For iPad, "Add to Home Screen" gives a
full-screen app without the address bar. The web player has no kiosk lockdown — use the Android app for real venues.

## Quick start (Docker)

Prerequisites: Docker, Node 22, Android Studio (JDK 17).

```bash
cp backend/.env.example backend/.env
docker compose up -d     # MySQL + MinIO + API on :4000 (runs migrations + seed)
cd dashboard && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
cd backend && npm install && npm run fake-device                     # simulated screen
```

Real player: open `android-player/` in Android Studio, set the server URL, run, and provision ([docs/provisioning.md](docs/provisioning.md)).

See each folder's README for details, tests and deployment.
