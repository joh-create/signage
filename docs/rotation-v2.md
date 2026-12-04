# v2: Ad rotation rules (supersedes playlists & schedules)

Decision (owner, 2026-11-30): playlists and schedules are removed. Each ad carries its own **run rules**;
every screen builds its loop automatically from the ads that target it. Priority = 1–10 weight.
**Folded into `architecture.md` (backend implemented 2026-11-30) — that file is authoritative; this note is history.**

## Run rules (on each ad)

```ts
AdRun {
  active: boolean,            // live / paused. New uploads: active=true, targetAll=true (upload = it plays)
  priority: number,           // 1..10, default 5. Higher plays earlier within each round of the loop
  playsPerLoop: number,       // 1..10, default 1 ("frequency"): times the ad appears in one loop, spread evenly
  startDate: string|null,     // YYYY-MM-DD inclusive, null = open
  endDate: string|null,
  days: number[],             // ISO 1=Mon..7=Sun, default all 7
  startTime: string|null,     // 'HH:MM'; both null = all day. end < start crosses midnight
  endTime: string|null,
  targetAll: boolean,         // true = every screen
  groupIds: number[],         // used when targetAll=false
  deviceIds: number[]         // used when targetAll=false (union with groups)
}
Ad gains:  run: AdRun
```

Campaign dates/status still apply on top (paused/ended campaign ⇒ ad excluded; campaign dates intersect run dates
— server sends the intersection as startDate/endDate).

## API changes

- **Removed:** `/playlists*`, `/schedules*`, `Device.defaultPlaylistId/defaultPlaylistName`, `Group.defaultPlaylistId/defaultPlaylistName`,
  `defaultPlaylistId` in `/devices/claim` and `PATCH /devices/:id`, `/groups` body `defaultPlaylistId`.
- `PATCH /ads/:id` accepts `run: Partial<AdRun>` (validated: priority/playsPerLoop 1..10, days 1..7 non-empty,
  times HH:MM both-or-neither, startDate ≤ endDate, ids exist). `POST /ads/:id/complete` sets defaults.
- `GET /ads` adds filters `?active=true|false&deviceId=` (deviceId ⇒ ads targeting that screen, directly/group/all).
- `GET /devices/:id` replaces `schedules` with `ads: Ad[]` (ads targeting this screen, active and ready).
- `PlayLogIn.playlistId` removed (ignored if sent).

## Manifest (device) — new shape

```ts
Manifest {
  version, generatedAt, timezone,
  ads: [{ adId, title, type, mimeType, url, sha256, sizeBytes,
          durationMs,        // image: defaultDurationMs; video: natural length (play to end)
          priority, playsPerLoop, days, startTime, endTime, startDate, endDate }],
  settings: { heartbeatSec, commandPollSec, manifestPollSec }
}
```
Included: ads that are `ready`, `active`, target this device (all / its group / it directly), campaign OK, and
`endDate` not in the past. `version` = sha256 of content excluding `url` and `generatedAt`.

## Loop builder (identical logic in JS and Kotlin, pure + unit tested)

```
isActive(ad, now in manifest.timezone):
  date within [startDate, endDate] (nulls open)
  and time window: both null → day(now) ∈ days
                   start < end → day ∈ days and start ≤ t < end
                   start > end → (day ∈ days and t ≥ start) or (day-1 ∈ days and t < end)   // day-1 wraps Mon→Sun
                   start == end → day ∈ days
  and media cached & verified (player side)

buildLoop(activeAds):   // UPDATED during implementation: smooth weighted round-robin (sort+swap could not
                        // spread e.g. 4/2/2 without wrap-around repeats). Authoritative copy: architecture.md.
  weight = playsPerLoop (clamped 1..10), priority clamped 1..10, current = 0, left = weight
  total = Σ weight; repeat total times:
    every ad: current += weight
    pick, among ads with left > 0 and not the ad that just played, the highest current
      (tie → higher priority, then lower adId); if none, allow the ad that just played
    picked.current -= total; picked.left -= 1; append
  wrap fix: if loop has > 2 items and last == first, remove the last and re-insert it at the earliest
  position i ≥ 1 whose neighbours (i-1, i) are both different ads (if none, put it back at the end)
  return list of ads (length = Σ playsPerLoop)
  examples (adId:playsPerLoop): 1:4,2:2,3:2 → 1,2,1,3,1,2,1,3 · 1:3,2:1,3:1 → 1,2,1,3,1 ·
            priorities 2/9/5, all 1 play → order 9,5,2
```
Player rebuilds the loop at the end of each loop and whenever the manifest changes or the active set changes
(check every minute). Nothing active → idle screen.

Reference JS implementation lives at `backend/public/player/rotation.js` (ES module, no deps) and is used by the
web player, `scripts/fake-device.js` and backend tests. Kotlin port: `com.signage.player.schedule.Rotation`.

## Web player (test on any tablet / browser)

- Served by the backend at `GET /player` (static files in `backend/public/player/`), so it is same-origin with the API.
- Flow identical to the Android app: register → show pairing code → poll → token in `localStorage` → manifest →
  preload media as blobs (verify SHA-256 with `crypto.subtle` when available — it is only available on https/localhost;
  skip verify otherwise) → loop with crossfade, muted videos (autoplay policy) → heartbeat 120 s, command poll 30 s,
  play logs batch upload with retry (queue in localStorage).
- "Tap to start" overlay (needed for fullscreen + wake lock); requests Screen Wake Lock when supported.
- Commands: refresh_playlist (re-sync), restart_app (location.reload), clear_cache (drop blobs, re-sync),
  reboot → same as restart, screenshot → `failed` {reason:'not supported in web player'}, update_app → `done` no-op.
- appVersion `web-1.0`, model from userAgent, hardwareId random UUID persisted in localStorage.
- No kiosk lockdown (browser) — that remains the Android app's job.

## Single-port serving

Backend serves `dashboard/dist` at `/` (SPA fallback for non-API, non-/files, non-/player paths) when the folder exists.
Dashboard built with `VITE_API_URL=/api/v1` (relative) for this mode. Root `run.ps1` starts the dev MariaDB (if not
running), builds the dashboard if `dist` is missing, and starts the API. Then everything is at `http://<LAN-IP>:4150`:
`/` dashboard, `/player` web player, `/docs` API docs.
