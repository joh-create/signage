import { query, one, inList } from '../db.js';
import { conflict, badRequest } from '../lib/http.js';
import { commandAction, EXPIRE_AFTER_MS, normalizeServerUrl, normalizeWifi } from '../services/commands.js';
import { mapDeviceCommand } from '../mappers.js';

/** Resolve payload for a command type (update_app -> concrete releaseId). */
export async function resolvePayload(type, payload) {
  if (type === 'set_server_url') {
    const url = normalizeServerUrl(payload?.url);
    if (!url) throw badRequest('payload.url must be an http:// or https:// address, e.g. https://signage.example.com');
    return { url };
  }
  if (type === 'set_wifi') {
    const w = normalizeWifi(payload);
    if (w.error) throw badRequest(w.error);
    return w.value;
  }
  if (type !== 'update_app') return payload ?? null;
  const releaseId = payload?.releaseId;
  const rel = releaseId
    ? await one(`SELECT id FROM app_releases WHERE id = ? AND status = 'ready'`, [releaseId])
    : await one(`SELECT id FROM app_releases WHERE status = 'ready' ORDER BY version_code DESC LIMIT 1`);
  if (!rel) throw conflict('No ready app release available');
  return { releaseId: rel.id };
}

/** Insert commands for devices; returns inserted ids. */
export async function createCommands(deviceIds, type, payload, userId) {
  const json = payload == null ? null : JSON.stringify(payload);
  const ids = [];
  for (const deviceId of deviceIds) {
    const r = await query(`INSERT INTO commands (device_id, type, payload, created_by) VALUES (?, ?, ?, ?)`, [
      deviceId,
      type,
      json,
      userId ?? null,
    ]);
    ids.push(r.insertId);
  }
  return ids;
}

/** Pick commands due for delivery, mark them sent, return device-facing objects. */
export async function deliverCommands(deviceId, now = new Date()) {
  const rows = await query(
    `SELECT id, type, payload, status, created_at, sent_at FROM commands
     WHERE device_id = ? AND status IN ('pending','sent') AND created_at > ?
     ORDER BY id`,
    [deviceId, new Date(now.getTime() - EXPIRE_AFTER_MS)],
  );
  const due = rows.filter(
    (r) => commandAction({ status: r.status, createdAt: r.created_at, sentAt: r.sent_at }, now) === 'deliver',
  );
  if (due.length) {
    await query(`UPDATE commands SET status = 'sent', sent_at = ? WHERE id IN (?) AND status IN ('pending','sent')`, [
      now,
      inList(due.map((r) => r.id)),
    ]);
  }
  return due.map(mapDeviceCommand);
}

export async function expireCommands(now = new Date()) {
  const r = await query(
    `UPDATE commands SET status = 'expired', completed_at = ? WHERE status IN ('pending','sent') AND created_at < ?`,
    [now, new Date(now.getTime() - EXPIRE_AFTER_MS)],
  );
  return r.affectedRows;
}
