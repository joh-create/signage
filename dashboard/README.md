# Dashboard

Admin web app for the signage network: screens, ads (with run rules), advertisers, proof-of-play reports and player app releases.

**Stack:** Vite · React 18 · TypeScript · react-router · recharts. Plain CSS, no UI framework.
The API contract is in [`../docs/architecture.md`](../docs/architecture.md) and [`../docs/rotation-v2.md`](../docs/rotation-v2.md).
All API types and calls are in `src/types.ts` and `src/api.ts`.

## How running ads works

1. **Advertisers → + New advertiser** (name, phone, email).
2. Open the advertiser → **+ Add ad**: pick a photo or video, then in the same form choose
   **Where** (all screens or chosen screens/groups), **When** (always, or custom dates/days/hours),
   **How often** (plays per loop 1–10, priority 1–10) and **Playing/Paused**. Save uploads the file and applies
   the settings together, so the ad never plays before they are saved.
3. Click any ad card to change its settings or remove it. Each card shows one status line and plays in the last 7 days.
4. Ads uploaded without an advertiser appear under **Unassigned ads** on the Advertisers page — open one to assign it.
5. Each screen builds its loop from the playing ads that target it; the screen's page shows the current loop.

## Run locally

Requires Node 20+ and a running backend (see `../backend/README.md`).

**Served by the backend (simplest):** build once and open `http://<host>:4150/`. Leave `VITE_API_URL` unset
so the API base is the relative `/api/v1`, which works from any host, including a LAN IP.

```bash
cd dashboard
npm install
npm run build                 # backend serves dashboard/dist at /
```

**Dev mode (hot reload):**

```bash
cd dashboard
cp .env.example .env          # VITE_API_URL=http://localhost:4150/api/v1
npm install
npx vite --port 5180          # http://localhost:5180 (the backend's CORS_ORIGINS must include this origin)
```

Sign in with the admin user created by the backend seed.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run typecheck` | TypeScript check only |
| `npm run build` | Type check + production build to `dist/` |
| `npm run preview` | Serve the production build locally |

## Test on a tablet

The Overview page has the steps. Open `http://<backend-host>:4150/player` in the tablet's browser, tap Start, then enter
the pairing code under **Screens → Pair screen**.

## S3 CORS (only with `STORAGE_DRIVER=s3`)

The browser uploads files directly to S3 with presigned PUT URLs. Your bucket needs a CORS rule allowing the dashboard origin:

```json
[
  {
    "AllowedOrigins": ["http://localhost:5180", "https://admin.example.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## Docker / production

`VITE_API_URL` is baked in at build time. Leave it empty when the backend serves the dashboard on the same origin.

```bash
docker build -t signage-dashboard --build-arg VITE_API_URL=https://api.example.com/api/v1 .
docker run -p 8080:80 signage-dashboard
```

The image serves the static build with nginx and falls back to `index.html` for client-side routes (`nginx.conf`).
You can also deploy `dist/` to S3 + CloudFront; set the CloudFront 403/404 error response to `/index.html` (200).

## Structure

```
src/
  api.ts            fetch wrapper, typed endpoints, presigned upload with progress
  types.ts          API types (mirror the docs)
  rotation.ts       loop builder (TS copy of backend/public/player/rotation.js), used for the loop preview
  auth.tsx          login state; JWT in localStorage; any 401 logs out
  hooks.ts          useAsync (load + optional polling), useAction
  lookups.ts        venues/groups for selects
  media.ts          client-side file validation and duration/dimension probing
  components/       Layout, Modal, RunSettingsModal, ConfirmButton, StatusBadge, AdPreview, Toast, ...
  pages/            Overview, Screens, ScreenDetail, Advertisers, AdvertiserDetail, Reports, Settings, Login
```

## Notes

- Screen status and the overview refresh every 15 s (polling pauses while the tab is hidden).
- Uploads run one at a time: the browser reads the video duration and size, uploads with a progress bar, then the backend verifies the file and computes its SHA-256.
- Roles: `admin` can edit everything. `viewer` is read-only, and edit buttons are hidden (the backend enforces this too).
- Report dates are UTC, the same as the API.
