import { query, one } from '../db.js';
import { computeHealth, ONLINE_GAP_CAP_SEC } from '../services/health.js';

const HOUR_MS = 3600 * 1000;
const hourStart = (d) => new Date(Math.floor(d.getTime() / HOUR_MS) * HOUR_MS);

/** Add the time since the screen's previous contact to this hour's "reachable" tally. */
export async function recordOnlineTime(deviceId, lastSeenAt, now = new Date()) {
  if (!lastSeenAt) return;
  const gapSec = Math.round((now.getTime() - new Date(lastSeenAt).getTime()) / 1000);
  const add = Math.min(gapSec, ONLINE_GAP_CAP_SEC);
  if (add <= 0) return;
  const hour = hourStart(now);
  await query('INSERT IGNORE INTO device_online_hours (device_id, hour_start, online_sec) VALUES (?, ?, 0)', [deviceId, hour]);
  await query('UPDATE device_online_hours SET online_sec = online_sec + ? WHERE device_id = ? AND hour_start = ?', [add, deviceId, hour]);
}

const hours = (sec) => Math.round((sec / 3600) * 10) / 10;

/** Hours reachable / hours ads were on screen over the last 24 h, 7 d and 30 d, plus the health score. */
export async function loadHealth(device, now = new Date()) {
  const since = (days) => new Date(now.getTime() - days * 24 * HOUR_MS);
  const monitoredMs = device.claimed_at ? now.getTime() - new Date(device.claimed_at).getTime() : 0;
  const windows = [['h24', 1], ['d7', 7], ['d30', 30]];

  const online = {};
  let online24Sec = 0;
  const playing = {};
  for (const [key, days] of windows) {
    const o = await one('SELECT COALESCE(SUM(online_sec), 0) AS s FROM device_online_hours WHERE device_id = ? AND hour_start >= ?', [
      device.id,
      hourStart(since(days)),
    ]);
    const p = await one('SELECT COALESCE(SUM(duration_ms), 0) AS s FROM play_logs WHERE device_id = ? AND started_at >= ?', [
      device.id,
      since(days),
    ]);
    if (key === 'h24') online24Sec = Number(o?.s ?? 0);
    online[key] = hours(Number(o?.s ?? 0));
    playing[key] = hours(Number(p?.s ?? 0) / 1000);
  }

  // Share of the last 24 h (or of the time we've watched it, if newer) the screen was reachable.
  const windowSec = Math.min(24 * 3600, monitoredMs / 1000);
  const onlinePct24h = windowSec > 600 ? Math.min(100, (online24Sec * 100) / windowSec) : null;
  const total = Number(device.total_storage_mb);
  const freeStoragePct = total > 0 && device.free_storage_mb != null ? (Number(device.free_storage_mb) * 100) / total : null;

  const score = computeHealth({
    status: device.status,
    online: device.status === 'active' && !!device.online,
    onlinePct24h,
    freeStoragePct,
    wifiRssi: device.wifi_rssi == null ? null : Number(device.wifi_rssi),
    lastError: device.last_error,
    uptimeSec: device.uptime_sec == null ? null : Number(device.uptime_sec),
  });
  return { ...score, onlineHours: online, playingHours: playing, onlinePct24h: onlinePct24h == null ? null : Math.round(onlinePct24h) };
}
