import { Router } from 'express';
import { z } from 'zod';
import { randomToken } from '../lib/crypto.js';
import { query, one, updateById, inList } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, HttpError } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { DEVICE_SELECT, AD_SELECT, mapDevice, mapHeartbeat, mapCommand, mapAd } from '../mappers.js';
import { TARGETS_DEVICE_SQL } from '../data/manifest.js';
import { normalizePairingCode, isValidPairingCode } from '../services/pairing.js';
import { screenVenueIds } from '../lib/scope.js';
import { ensureExitCode, rotateExitCode } from '../data/exitCode.js';
import { loadHealth } from '../data/health.js';
import { COMMAND_TYPES } from '../services/commands.js';
import { createCommands, resolvePayload } from '../data/commands.js';

const r = Router();

export const getDevice = async (id) => {
  const row = await one(`${DEVICE_SELECT} WHERE d.id = ?`, [id]);
  if (!row) throw notFound('Device');
  return mapDevice(row);
};

const listSchema = z.object({
  venueId: v.qId,
  groupId: v.qId,
  status: z.enum(['online', 'offline', 'pending', 'disabled']).optional(),
  q: z.string().trim().max(100).optional(),
});

r.get(
  '/',
  ah(async (req, res) => {
    const f = parse(listSchema, req.query);
    const where = [];
    const vals = [];
    const scope = await screenVenueIds(req.user);
    if (scope) where.push('d.venue_id IN (?)') && vals.push(scope);
    if (f.venueId) where.push('d.venue_id = ?') && vals.push(f.venueId);
    if (f.groupId) where.push('d.group_id = ?') && vals.push(f.groupId);
    if (f.status === 'online') where.push("d.status = 'active' AND d.online = 1");
    else if (f.status === 'offline') where.push("d.status = 'active' AND d.online = 0");
    else if (f.status) where.push('d.status = ?') && vals.push(f.status);
    if (f.q) where.push('d.name LIKE ?') && vals.push(`%${f.q}%`);
    // A TV that registered but was never paired shows only while its pairing code is still valid.
    where.push("NOT (d.status = 'pending' AND d.pairing_expires_at < ?)") && vals.push(new Date());
    const rows = await query(
      `${DEVICE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY d.status = 'pending' DESC, d.name`,
      vals,
    );
    res.json({ items: await Promise.all(rows.map(mapDevice)) });
  }),
);

const claimSchema = z.object({
  pairingCode: z.string().min(1).max(20),
  name: v.name,
  venueId: v.optId,
  groupId: v.optId,
});

r.post(
  '/claim',
  ah(async (req, res) => {
    const b = parse(claimSchema, req.body);
    const code = normalizePairingCode(b.pairingCode);
    if (!isValidPairingCode(code)) throw new HttpError(404, 'not_found', 'Invalid or expired pairing code');
    const d = await one('SELECT id FROM devices WHERE pairing_code = ? AND pairing_expires_at > ?', [code, new Date()]);
    if (!d) throw new HttpError(404, 'not_found', 'Invalid or expired pairing code');
    await updateById('devices', d.id, {
      name: b.name,
      venue_id: b.venueId,
      group_id: b.groupId,
      status: 'active',
      pairing_code: null,
      pairing_expires_at: null,
      claimed_at: new Date(),
      submission_token: randomToken(18), // per-screen QR target for self-serve ad submissions
    });
    res.status(201).json(await getDevice(d.id));
  }),
);

r.get(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const device = await getDevice(id);
    const scope = await screenVenueIds(req.user);
    if (scope && !scope.includes(Number(device.venueId))) throw notFound('Device');
    const [heartbeats, commands, ads] = await Promise.all([
      query('SELECT * FROM heartbeats WHERE device_id = ? ORDER BY received_at DESC LIMIT 30', [id]),
      query('SELECT * FROM commands WHERE device_id = ? ORDER BY id DESC LIMIT 20', [id]),
      query(
        `${AD_SELECT} WHERE a.status = 'ready' AND a.active = 1 AND a.review_status = 'approved' AND ${TARGETS_DEVICE_SQL} ORDER BY a.priority DESC, a.id`,
        [id, device.groupId ?? -1, device.venueId ?? -1],
      ),
    ]);
    res.json({
      ...device,
      heartbeats: heartbeats.map(mapHeartbeat),
      commands: commands.map(mapCommand),
      ads: await Promise.all(ads.map(mapAd)),
      // Only admins see the one-time code (managers/agents/viewers can read screens but not unlock them).
      exitCode: req.user?.role === 'admin' ? await ensureExitCode(id) : null,
      health: await loadHealth(await one('SELECT * FROM devices WHERE id = ?', [id])),
    });
  }),
);

// Give the person at the TV a fresh code (e.g. the old one was shared by mistake). Admin only (non-GET).
r.post(
  '/:id/exit-code',
  ah(async (req, res) => {
    const id = idParam(req);
    await getDevice(id);
    res.json({ exitCode: await rotateExitCode(id) });
  }),
);

const patchSchema = z.object({
  name: v.name.optional(),
  venueId: v.optId,
  groupId: v.optId,
  status: z.enum(['active', 'disabled']).optional(),
  soundEnabled: z.boolean().optional(),
  volume: z.number().int().min(0).max(100).nullable().optional(),
  submissionEnabled: z.boolean().optional(),
});

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const current = await getDevice(id);
    const b = parse(patchSchema, req.body);
    if (b.status && current.status === 'pending') {
      throw new HttpError(409, 'conflict', 'Claim the device with its pairing code first');
    }
    await updateById('devices', id, {
      name: b.name,
      venue_id: b.venueId,
      group_id: b.groupId,
      status: b.status,
      sound_enabled: b.soundEnabled === undefined ? undefined : b.soundEnabled ? 1 : 0,
      volume: b.volume,
      submission_enabled: b.submissionEnabled === undefined ? undefined : b.submissionEnabled ? 1 : 0,
      ...(b.status === 'disabled' ? { online: 0 } : {}),
    });
    // Toggling the QR on/off should show/hide on the screen promptly, not at the next manifest sync.
    if (b.submissionEnabled !== undefined && current.status === 'active') {
      await createCommands([id], 'refresh_playlist', null, req.user.id).catch(() => {});
    }
    res.json(await getDevice(id));
  }),
);

// Rotate a screen's public QR token (invalidates the old QR, e.g. if it leaked).
// The screen is told to refresh at once, so the new QR appears within a command poll
// (~30 s) instead of waiting for the next manifest sync.
r.post(
  '/:id/submission-token',
  ah(async (req, res) => {
    const id = idParam(req);
    const device = await getDevice(id);
    await updateById('devices', id, { submission_token: randomToken(18) });
    if (device.status === 'active') {
      await createCommands([id], 'refresh_playlist', null, req.user.id).catch(() => {});
    }
    res.json(await getDevice(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const del = await query('DELETE FROM devices WHERE id = ?', [idParam(req)]);
    if (!del.affectedRows) throw notFound('Device');
    res.status(204).end();
  }),
);

const NO_REBOOT = "This screen can't be rebooted remotely: the player app isn't Android device owner. Use Restart app, or the TV's power.";

const commandSchema = z.object({
  type: z.enum(COMMAND_TYPES),
  payload: z.record(z.any()).nullable().optional(),
});

r.post(
  '/:id/commands',
  ah(async (req, res) => {
    const id = idParam(req);
    const device = await getDevice(id);
    if (device.status === 'pending') throw new HttpError(409, 'conflict', 'Device is not claimed yet');
    const b = parse(commandSchema, req.body);
    if (b.type === 'reboot' && device.deviceOwner === false) throw badRequest(NO_REBOOT);
    const payload = await resolvePayload(b.type, b.payload);
    const [cmdId] = await createCommands([id], b.type, payload, req.user.id);
    res.status(201).json(mapCommand(await one('SELECT * FROM commands WHERE id = ?', [cmdId])));
  }),
);

r.get(
  '/:id/commands',
  ah(async (req, res) => {
    const id = idParam(req);
    await getDevice(id);
    const rows = await query('SELECT * FROM commands WHERE device_id = ? ORDER BY id DESC LIMIT 100', [id]);
    res.json({ items: rows.map(mapCommand) });
  }),
);

export default r;

// ---- /commands (bulk) ----
export const commandsRouter = Router();

const bulkSchema = commandSchema.extend({ deviceIds: z.array(v.id).min(1).max(1000) });

commandsRouter.post(
  '/bulk',
  ah(async (req, res) => {
    const b = parse(bulkSchema, req.body);
    let ids = [...new Set(b.deviceIds)];
    const found = await query(`SELECT id, device_owner FROM devices WHERE id IN (?) AND status <> 'pending'`, [inList(ids)]);
    if (found.length !== ids.length) throw new HttpError(404, 'not_found', 'One or more devices not found or not claimed');
    if (b.type === 'reboot') {
      const cannot = new Set(found.filter((d) => d.device_owner === 0).map((d) => d.id));
      ids = ids.filter((i) => !cannot.has(i)); // skip screens that can't reboot themselves
      if (!ids.length) throw badRequest(NO_REBOOT);
    }
    const payload = await resolvePayload(b.type, b.payload);
    const cmdIds = await createCommands(ids, b.type, payload, req.user.id);
    const rows = await query('SELECT * FROM commands WHERE id IN (?) ORDER BY id', [inList(cmdIds)]);
    res.status(201).json({ items: rows.map(mapCommand) });
  }),
);
