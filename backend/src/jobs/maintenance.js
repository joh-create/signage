import { config } from '../config.js';
import { query, inList } from '../db.js';
import { sendAlert } from '../alerts.js';
import { findNewlyOffline, offlineMessage } from '../services/offline.js';
import { expireCommands } from '../data/commands.js';

const DAY_MS = 24 * 3600 * 1000;

/** One maintenance pass: offline detection + alerts, command expiry, data retention. */
export async function runMaintenance(now = new Date()) {
  // 1. Offline detection
  const rows = await query(
    `SELECT d.id, d.name, d.status, d.online, d.last_seen_at, v.name AS venue_name
     FROM devices d LEFT JOIN venues v ON v.id = d.venue_id
     WHERE d.status = 'active' AND d.online = 1`,
  );
  const candidates = rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    online: !!r.online,
    lastSeenAt: r.last_seen_at,
    venueName: r.venue_name,
  }));
  const offline = findNewlyOffline(candidates, now, config.offlineAfterSec);
  if (offline.length) {
    const cutoff = new Date(now.getTime() - config.offlineAfterSec * 1000);
    // Re-check last_seen_at in the UPDATE so a heartbeat racing this job wins.
    await query('UPDATE devices SET online = 0 WHERE id IN (?) AND online = 1 AND last_seen_at < ?', [
      inList(offline.map((d) => d.id)),
      cutoff,
    ]);
    for (const d of offline) await sendAlert(`Screen offline: ${d.name}`, offlineMessage(d));
  }

  // 2. Commands older than 24h -> expired
  await expireCommands(now);

  // 3. Retention / cleanup (bounded batches)
  await query('DELETE FROM heartbeats WHERE received_at < ? LIMIT 10000', [
    new Date(now.getTime() - config.heartbeatRetentionDays * DAY_MS),
  ]);
  await query('DELETE FROM device_online_hours WHERE hour_start < ? LIMIT 10000', [new Date(now.getTime() - 90 * DAY_MS)]);
  await query(
    `DELETE FROM devices WHERE status = 'pending' AND token_hash IS NULL AND claimed_at IS NULL
       AND pairing_expires_at < ? LIMIT 1000`,
    [new Date(now.getTime() - DAY_MS)],
  );
  await query(`DELETE FROM ads WHERE status = 'uploading' AND created_at < ? LIMIT 1000`, [
    new Date(now.getTime() - DAY_MS),
  ]);
}

/** Start the periodic job; returns a stop function. */
export function startMaintenance() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runMaintenance();
    } catch (err) {
      console.error('[maintenance] failed:', err);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, config.jobIntervalSec * 1000);
  timer.unref();
  setTimeout(tick, 5000).unref();
  return () => clearInterval(timer);
}
