# Architecture & API Contract

This file is the **single source of truth** shared by `/backend`, `/dashboard` and `/android-player`.
If code and this file disagree, this file wins.

## Overview

```
 ┌──────────────┐   JWT (REST)    ┌───────────────────┐  signed PUT/GET   ┌──────────────────────┐
 │  Dashboard   │ ──────────────► │ Backend (Express) │ ────────────────► │ Media: local disk or │
 │ React + Vite │ ◄── poll 15s ── │ MySQL 8 / MariaDB │                   │ S3 (+CloudFront)     │
 └──────────────┘                 └────────▲──────────┘                   └──────────▲───────────┘
                                           │ device token (REST, polling)            │ media download
                       ┌───────────────────┴─────┐ ──────────────────────────────────┘
                       │ Android player (kiosk)  │  plays from local cache, works offline
                       │ Web player (/player)    │  same API, any tablet/browser, for testing
                       └─────────────────────────┘
```

Design choices (kept deliberately simple, same model as Xibo / Anthias / piSignage):

- **Ads carry their own run rules** (screens, dates, days/hours, priority, frequency). There are no playlists or
  schedules: every screen builds its loop automatically from the ads that target it.
- **Polling only.** Player polls `GET /device/commands` every 30 s and sends a heartbeat every 120 s. Heartbeat
  response also carries pending commands. No MQTT/FCM (many commercial displays lack Google Play Services).
- **Server builds a manifest** (the ads for that screen + their rules); the player decides what plays now, locally, in
  the venue timezone — so time-of-day switching works offline.
- **Offline detection** is an in-process job in the backend (every 60 s). Single backend instance assumed.
- **Media**: dashboard uploads directly to storage with a signed PUT; backend then streams the object once to compute
  SHA-256 + size. Devices download via signed GET URLs (or CloudFront when `CDN_BASE_URL` is set) and verify SHA-256.
  `STORAGE_DRIVER=local` keeps files on disk and serves them from the backend (`/files/...`); `s3` uses S3/MinIO.
- **Single port**: the backend also serves the web player at `/player` and, when `dashboard/dist` exists, the dashboard
  at `/` — so everything is reachable at `http://<server>:<port>`.
- Single tenant: only the network owner and staff log in.

## Conventions

- Base path: `/api/v1`. JSON, **camelCase** keys. Timestamps ISO-8601 UTC strings (`2026-11-30T10:00:00.000Z`).
  Dates `YYYY-MM-DD`. Times of day `HH:MM` (24h).
- IDs are integers.
- Errors: HTTP status + `{ "error": { "code": "not_found", "message": "Device not found" } }`.
  Codes: `bad_request`, `validation_error`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `rate_limited`, `internal`.
- List endpoints return `{ "items": [...] }` (no pagination unless stated). Creates return `201`.
- Admin auth: `Authorization: Bearer <jwt>` (12 h expiry). Device auth: `Authorization: Bearer <deviceToken>`.
- Days of week: ISO numbers, `1 = Monday … 7 = Sunday`.

## Data objects (as returned by the API)

```ts
User      { id, email, name, role: 'admin' | 'viewer' }
Venue     { id, name, address, city, timezone /* IANA */, deviceCount }
Group     { id, name, deviceCount }
Device    { id, name, status: 'pending'|'active'|'disabled', online: boolean,
            venueId, venueName, groupId, groupName,
            model, osVersion, appVersion, lastSeenAt: string|null,
            currentAdId: number|null, currentAdTitle: string|null,
            uptimeSec, freeStorageMb, totalStorageMb, wifiSsid, wifiRssi, lastError,
            screenshotUrl: string|null, screenshotAt: string|null, createdAt }
Heartbeat { id, receivedAt, appVersion, uptimeSec, freeStorageMb, totalStorageMb, currentAdId, wifiSsid, wifiRssi, lastError }
            // devices also store ipAddress + wifiScan [{ssid,rssi}] from heartbeats; GET /devices/:id adds health:
            // {score 0-100, level, factors[], onlineHours{h24,d7,d30}, playingHours{...}} (online time = hourly tally in device_online_hours)
Command   { id, deviceId, type: CommandType, payload: object|null,
            status: 'pending'|'sent'|'done'|'failed'|'expired', result: object|null,
            createdAt, sentAt, completedAt }
CommandType = 'refresh_playlist'|'restart_app'|'reboot'|'clear_cache'|'screenshot'|'update_app'|'set_server_url'|'set_wifi'
              // 'set_wifi' payload {ssid, password?, hidden?}: the TV joins that network, keeps it only if the server is
              // still reachable (else reverts); the password is erased from the command once the TV reports back
              // 'refresh_playlist' keeps its name for compatibility: it means "re-sync the manifest now"
Ad        { id, title, type: 'video'|'image', mimeType, sizeBytes, sha256: string|null,
            durationMs: number|null /* natural video length */, width, height,
            defaultDurationMs /* how long an image shows, default 10000 */,
            tags: string[], advertiserId, advertiserName, campaignId, campaignName,
            status: 'uploading'|'ready'|'archived', run: AdRun,
            url: string|null /* signed preview, ready only */, createdAt }
AdRun     { active: boolean,          // live / paused. New uploads: active=true, targetAll=true (upload = it plays)
            priority: number,         // 1..10, default 5. Higher plays earlier within each round of the loop
            playsPerLoop: number,     // 1..10, default 1 ("frequency"): times per loop, spread evenly
            startDate: string|null,   // inclusive, null = open
            endDate: string|null,
            days: number[],           // default all 7
            startTime: string|null,   // 'HH:MM'; both null = all day; end < start crosses midnight; start == end = all day
            endTime: string|null,
            targetAll: boolean,       // true = every screen
            venueIds: number[],       // used when targetAll=false: every screen in these venues (incl. added later)
            groupIds: number[],       // used when targetAll=false
            deviceIds: number[],      // used when targetAll=false (union with venues and groups)
            noScreens: boolean }      // read-only: specific targets chosen but all were deleted -> plays nowhere
Advertiser { id, name, contactName, email, phone, notes, adCount }
Campaign  { id, advertiserId, advertiserName, name, startDate, endDate,
            status: 'active'|'paused'|'ended', notes, adCount }
AppRelease { id, versionCode, versionName, sizeBytes, sha256, notes, status: 'uploading'|'ready', createdAt }
```

Campaign dates/status apply on top of run rules: a paused or ended campaign excludes its ads, and campaign dates are
intersected with the ad's run dates.

## Admin API (JWT)

| Method | Path | Body / Query | Response |
|---|---|---|---|
| POST | `/auth/login` | `{email,password}` | `{token, user}` |
| GET | `/auth/me` | | `{user}` |
| GET | `/venues` | | `{items: Venue[]}` |
| POST | `/venues` | `{name,address?,city?,timezone}` | `Venue` |
| PATCH | `/venues/:id` | partial | `Venue` |
| DELETE | `/venues/:id` | | `204` (409 if devices attached) |
| GET/POST/PATCH/DELETE | `/groups`, `/groups/:id` | `{name}` | `Group` |
| GET | `/devices` | `?venueId&groupId&status=online\|offline\|pending\|disabled&q` | `{items: Device[]}` |
| GET | `/devices/:id` | | `Device & {heartbeats: Heartbeat[] /* last 30 */, commands: Command[] /* last 20 */, ads: Ad[] /* active, ready ads targeting this screen, priority desc */}` |
| POST | `/devices/claim` | `{pairingCode,name,venueId?,groupId?}` | `Device` (404 bad/expired code) |
| PATCH | `/devices/:id` | `{name?,venueId?,groupId?,status?: 'active'\|'disabled'}` | `Device` |
| DELETE | `/devices/:id` | | `204` |
| POST | `/devices/:id/commands` | `{type, payload?}` | `Command` (for `update_app`, payload `{releaseId?}`; omitted = latest) |
| POST | `/commands/bulk` | `{deviceIds:number[], type, payload?}` | `{items: Command[]}` |
| GET | `/devices/:id/commands` | | `{items: Command[]}` |
| POST | `/ads/upload-url` | `{filename, mimeType, sizeBytes, title?, advertiserId?}` | `{adId, uploadUrl, headers: {"Content-Type": string}}` |
| POST | `/ads/:id/complete` | `{durationMs?, width?, height?, title?, advertiserId?, defaultDurationMs?, run?: Partial<AdRun>}` | `Ad` (backend hashes object; optional settings are validated like PATCH and saved in the same transaction as `ready`, so the ad is never live before they apply; omitted run → defaults) |
| GET | `/ads` | `?q&type&tag&advertiserId&campaignId&status&active=true\|false&deviceId` (default excludes archived; `deviceId` = ads targeting that screen directly, via its group, or all) | `{items: Ad[]}` |
| GET | `/ads/:id` | | `Ad` |
| PATCH | `/ads/:id` | `{title?,tags?,advertiserId?,campaignId?,defaultDurationMs?,run?: Partial<AdRun>}` | `Ad` |
| DELETE | `/ads/:id` | | `204` (archives and pauses) |
| GET | `/tags` | | `{items: string[]}` |
| GET/POST/PATCH/DELETE | `/advertisers`, `/advertisers/:id` | `{name,contactName?,email?,phone?,notes?}` | `Advertiser` |
| GET/POST/PATCH/DELETE | `/campaigns`, `/campaigns/:id` | `{advertiserId,name,startDate,endDate,status?,notes?}`; GET `?advertiserId` | `Campaign` |
| GET | `/reports/plays` | `?from&to` (dates, inclusive, required) `&groupBy=ad\|device\|day\|venue&adId&deviceId&venueId&advertiserId&campaignId` | `{rows: [{key, label, plays, durationMs}], totals: {plays, durationMs}}` |
| GET | `/reports/plays.csv` | same query | `text/csv` file. Without `groupBy`: raw rows `startedAt,device,venue,ad,advertiser,campaign,durationMs,completed` |
| GET | `/app-releases` | | `{items: AppRelease[]}` |
| POST | `/app-releases/upload-url` | `{versionCode, versionName, sizeBytes, notes?}` | `{releaseId, uploadUrl, headers}` |
| POST | `/app-releases/:id/complete` | | `AppRelease` |
| GET | `/dashboard/summary` | | `{devices:{total,online,offline,pending}, playsToday, adsReady}` |

`PATCH /ads/:id` `run` is merged into the stored rules and then validated as a whole: `priority`/`playsPerLoop` 1..10,
`days` non-empty 1..7, `startTime`/`endTime` both set or both null, `startDate ≤ endDate`, group/device ids must exist,
and when `targetAll=false` at least one group or screen. Changes reach screens on their next poll (≤ 30 s).

`/reports/*` day grouping and from/to boundaries use UTC dates (simple and predictable).

## Device API

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/device/register` | none (rate limited) | `{hardwareId, model, osVersion, appVersion}` | `{pairingCode /* 6 chars A-Z2-9 */, registrationSecret, expiresAt}` |
| POST | `/device/register/poll` | none | `{registrationSecret}` | `{status:'pending'}` or `{status:'claimed', deviceId, deviceToken}`; 404 = unknown/expired → register again |
| GET | `/device/manifest` | device | header `If-None-Match` | `304` or `Manifest` with `ETag: "<version>"` |
| POST | `/device/heartbeat` | device | `HeartbeatIn` | `{manifestVersion, commands: DeviceCommand[]}` |
| GET | `/device/commands` | device | | `{manifestVersion, commands: DeviceCommand[]}` |
| POST | `/device/commands/:id/result` | device | `{status:'done'\|'failed', result?: object}` | `{ok:true}` |
| POST | `/device/play-logs` | device | `{logs: PlayLogIn[]}` (max 500) | `{accepted: number}` (idempotent on `id`) |
| POST | `/device/screenshot` | device | raw `image/jpeg` body (≤ 5 MB) | `{ok:true}` |
| GET | `/device/app-update` | device | `?releaseId` (optional, default latest ready) | `{versionCode, versionName, url, sha256, sizeBytes}` or 404 |

Registration flow:
1. Player (no token) calls `register`, shows the pairing code full-screen, polls `register/poll` every 5 s.
2. Admin enters the code in the dashboard (`/devices/claim`). Device becomes `active`.
3. Next poll generates a fresh device token (only the SHA-256 hash is stored), returns it once and clears the secret.
4. Re-registering an existing `hardwareId` (e.g. app data wiped) reuses the same device row, issues a new code;
   the old token remains valid until the new claim. Codes expire after 15 min (player re-registers).
5. Any device endpoint returning `401` makes the player wipe its token and re-register. A `disabled` device gets `403`
   (player keeps playing cached content, keeps polling).

```ts
Manifest {
  version: string,              // sha256 of the content excluding url and generatedAt
  generatedAt: string,
  timezone: string,             // venue timezone, default 'UTC'
  ads: [{ adId, title, type: 'image'|'video', mimeType,
          url,                  // signed, valid 24 h (or CDN URL); local storage: host the device connected with
          sha256, sizeBytes,
          durationMs,           // image: defaultDurationMs; video: natural length (player plays video to end)
          priority, playsPerLoop, days, startTime, endTime,
          startDate, endDate }],  // run dates ∩ campaign dates
  settings: { heartbeatSec: 120, commandPollSec: 30, manifestPollSec: 300 }
}
HeartbeatIn { appVersion, uptimeSec, freeStorageMb, totalStorageMb, currentAdId: number|null,
              wifiSsid: string|null, wifiRssi: number|null /* -200..0 */, lastError: string|null, manifestVersion: string|null }
DeviceCommand { id, type: CommandType, payload: object|null }
PlayLogIn { id /* uuid generated on device */, adId, startedAt, durationMs, completed: boolean }
```

Ads included in a manifest: `status='ready'`, `run.active`, targeting the device (all screens / its group / it directly),
campaign (if any) `active` and not ended, and effective `endDate` not in the past. Future-dated ads are included so
screens pre-cache them; the player enforces dates.

Commands: `pending` → `sent` (when delivered in a commands/heartbeat response) → `done`/`failed` (device result).
`sent` commands not completed in 10 min are redelivered; commands older than 24 h become `expired`.
Device executes command ids at most once (keeps a list of executed ids).

## Ad rotation (player side, pure functions)

Reference implementation: `backend/public/player/rotation.js` (ES module, no deps), used by the web player,
`scripts/fake-device.js` and backend tests (`test/rotation.test.js`). The Android app has a line-by-line Kotlin port
(`com.signage.player.schedule.Rotation`); keep them identical.

```
isActive(ad, now)   // now = {date 'YYYY-MM-DD', day 1..7, minutes} in manifest.timezone
  date within [startDate, endDate] (nulls open)
  and time window: both null  → day ∈ days
                   start < end → day ∈ days and start ≤ t < end
                   start > end → (day ∈ days and t ≥ start) or (day-1 ∈ days and t < end)   // day-1 wraps Mon→Sun
                   start == end → day ∈ days
  (empty days = every day)

buildLoop(activeAds)   // smooth weighted round-robin (as in nginx)
  weight = playsPerLoop (clamped 1..10), priority clamped 1..10, current = 0, left = weight
  total = Σ weight; repeat total times:
    every ad: current += weight
    pick, among ads with left > 0 and not the ad that just played, the highest current
      (tie → higher priority, then lower adId); if none, allow the ad that just played
    picked.current -= total; picked.left -= 1; append
  wrap fix: if the loop has > 2 items and last == first, remove the last and re-insert it at the earliest
  position i ≥ 1 whose neighbours (i-1, i) are both different ads (if none, put it back at the end)
  → each ad plays exactly playsPerLoop times, spread evenly, no back-to-back repeats when avoidable;
    with equal frequencies, higher priority plays first

currentLoop = buildLoop(ads where isActive(ad, now) and media cached & verified)
```

The player rebuilds the loop at the end of each loop and whenever the manifest changes or the set of active ads
changes (check at every item boundary / every minute). Nothing active → idle (black) screen.

## Web player

`GET /player/` (static files in `backend/public/player/`, same origin as the API) — for testing on any tablet or browser.
Flow identical to the Android app: register → pairing code → poll → token in `localStorage` → manifest → media cached
in IndexedDB (verified with SHA-256 when `crypto.subtle` exists — https/localhost only; size-checked otherwise) →
loop with crossfade, muted videos (autoplay policy) → heartbeat, command poll, play logs (queued in `localStorage`,
retried until accepted). "Tap to start" enters fullscreen and requests a screen wake lock. Tapping the top-left corner
5 times within 3 s shows a status panel (sync now, unpair). Commands: `refresh_playlist` re-syncs, `restart_app`/`reboot`
reload the page, `clear_cache` drops cached media and re-syncs, `screenshot` → `failed` (not supported),
`update_app` → `done` (no-op). `appVersion` = `web-1.0`. No kiosk lockdown — that is the Android app's job.

## Offline alerts

Backend job every 60 s: active devices with `online=1` and `last_seen_at < now - OFFLINE_AFTER_SEC (300)` → `online=0`,
send alert "Screen X at Venue Y offline since …". On next heartbeat from an offline device → `online=1`, "back online" alert.
Alert channels (both optional, env-configured): Telegram bot (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) and SMTP email
(`SMTP_URL`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`).
