import { query } from '../db.js';
import { sendAlert } from '../alerts.js';
import { recordOnlineTime } from './health.js';
import { isBackOnline, onlineMessage } from '../services/offline.js';

/**
 * Record device contact: update `fields` (snake_case columns) plus last_seen_at/online.
 * Sends a "back online" alert if the device had been marked offline.
 * @param {object} device raw device row (from deviceAuth, includes venue_name)
 */
export async function markSeen(device, fields = {}, now = new Date()) {
  const entries = Object.entries({ ...fields, last_seen_at: now, online: 1 }).filter(([, v]) => v !== undefined);
  await query(`UPDATE devices SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [
    ...entries.map(([, v]) => v),
    device.id,
  ]);
  await recordOnlineTime(device.id, device.last_seen_at, now);
  const view = { name: device.name, venueName: device.venue_name, status: device.status, online: !!device.online, lastSeenAt: device.last_seen_at };
  if (isBackOnline(view)) sendAlert(`Screen online: ${device.name}`, onlineMessage(view));
}
