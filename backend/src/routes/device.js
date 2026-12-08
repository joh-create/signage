// Device-facing API used by the Android player. See docs/architecture.md "Device API".
import express, { Router } from 'express';
import { z } from 'zod';
import { query, one, inList } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, HttpError } from '../lib/http.js';
import { sha256Hex, randomToken } from '../lib/crypto.js';
import { deviceAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { generatePairingCode, PAIRING_TTL_MS } from '../services/pairing.js';
import { finalizeManifest } from '../services/manifest.js';
import { loadManifest } from '../data/manifest.js';
import { deliverCommands } from '../data/commands.js';
import { markSeen } from '../data/devices.js';
import { consumeExitCode } from '../data/exitCode.js';
import { mediaUrl, presignGet, putObject } from '../storage.js';

const r = Router();

// ---------- registration (no auth) ----------

const registerSchema = z.object({
  hardwareId: z.string().trim().min(4).max(128),
  model: z.string().trim().max(128).nullish(),
  osVersion: z.string().trim().max(64).nullish(),
  appVersion: z.string().trim().max(64).nullish(),
});

r.post(
  '/register',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 30 }),
  ah(async (req, res) => {
    const b = parse(registerSchema, req.body);
    const secret = randomToken();
    const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generatePairingCode();
      try {
        const existing = await one('SELECT id FROM devices WHERE hardware_id = ?', [b.hardwareId]);
        const fields = [code, expiresAt, sha256Hex(secret), b.model ?? null, b.osVersion ?? null, b.appVersion ?? null];
        if (existing) {
          // Re-registration (e.g. app data wiped): keep the row; old token stays valid until re-claimed.
          await query(
            `UPDATE devices SET pairing_code = ?, pairing_expires_at = ?, registration_secret_hash = ?,
               model = ?, os_version = ?, app_version = ? WHERE id = ?`,
            [...fields, existing.id],
          );
        } else {
          await query(
            `INSERT INTO devices (pairing_code, pairing_expires_at, registration_secret_hash, model, os_version, app_version,
               name, hardware_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
            [...fields, `New screen ${code}`, b.hardwareId],
          );
        }
        return res.json({ pairingCode: code, registrationSecret: secret, expiresAt: expiresAt.toISOString() });
      } catch (err) {
        if (err?.errno === 1062) continue; // pairing code collision or concurrent insert: retry
        throw err;
      }
    }
    throw new HttpError(500, 'internal', 'Could not allocate a pairing code');
  }),
);

r.post(
  '/register/poll',
  ah(async (req, res) => {
    const { registrationSecret } = parse(z.object({ registrationSecret: z.string().min(20).max(200) }), req.body);
    const secretHash = sha256Hex(registrationSecret);
    const d = await one('SELECT id, pairing_code, pairing_expires_at FROM devices WHERE registration_secret_hash = ?', [
      secretHash,
    ]);
    if (!d) throw new HttpError(404, 'not_found', 'Registration not found; register again');
    if (d.pairing_code) {
      if (new Date(d.pairing_expires_at) <= new Date()) {
        throw new HttpError(404, 'not_found', 'Pairing code expired; register again');
      }
      return res.json({ status: 'pending' });
    }
    // Claimed: issue the token exactly once.
    const token = randomToken();
    const upd = await query(
      `UPDATE devices SET token_hash = ?, token_issued_at = ?, registration_secret_hash = NULL
       WHERE id = ? AND registration_secret_hash = ?`,
      [sha256Hex(token), new Date(), d.id, secretHash],
    );
    if (upd.affectedRows !== 1) throw new HttpError(404, 'not_found', 'Registration not found; register again');
    res.json({ status: 'claimed', deviceId: d.id, deviceToken: token });
  }),
);

// ---------- authenticated device endpoints ----------

r.use(deviceAuth);

r.get(
  '/manifest',
  ah(async (req, res) => {
    const built = await loadManifest(req.device.id);
    await markSeen(req.device, { last_manifest_version: built.version });
    res.set('ETag', `"${built.version}"`);
    res.set('Cache-Control', 'no-store');
    const inm = (req.get('if-none-match') || '').replace(/^W\//, '').replace(/"/g, '').trim();
    if (inm && inm === built.version) return res.status(304).end();
    const urls = new Map(await Promise.all(built.mediaKeys.map(async (m) => [m.adId, await mediaUrl(m.key)])));
    res.json(finalizeManifest(built, urls));
  }),
);

const heartbeatSchema = z.object({
  appVersion: z.string().max(64).nullish(),
  uptimeSec: z.number().nonnegative().nullish(),
  freeStorageMb: z.number().nonnegative().nullish(),
  totalStorageMb: z.number().nonnegative().nullish(),
  currentAdId: z.number().int().positive().nullish(),
  wifiSsid: z.string().max(64).nullish(),
  wifiRssi: z.number().int().min(-200).max(0).nullish(),
  lastError: z.string().nullish(),
  manifestVersion: z.string().max(64).nullish(),
  /** Player is Android device owner (can reboot, kiosk). Older apps omit it. */
  deviceOwner: z.boolean().nullish(),
  /** Screen is in standby (black, nothing playing) after a screen_off command. */
  standby: z.boolean().nullish(),
  /** The TV's own IP address and the Wi-Fi networks it can see (for the dashboard's Wi-Fi picker). */
  ipAddress: z.string().max(45).nullish(),
  wifiScan: z
    .array(z.object({ ssid: z.string().min(1).max(64), rssi: z.number().int().min(-200).max(0) }))
    .max(40)
    .nullish(),
});

/** Payload of a set_wifi command without its password. */
const scrubWifi = (row) => {
  const p = typeof row?.payload === 'string' ? JSON.parse(row.payload) : (row?.payload ?? {});
  const { password, ...rest } = p;
  return { ...rest, passwordSet: !!password };
};

const round = (n) => (n == null ? null : Math.round(n));

r.post(
  '/heartbeat',
  ah(async (req, res) => {
    const b = parse(heartbeatSchema, req.body);
    const now = new Date();
    const lastError = b.lastError ? b.lastError.slice(0, 2000) : null;
    const hb = {
      app_version: b.appVersion ?? null,
      uptime_sec: round(b.uptimeSec),
      free_storage_mb: round(b.freeStorageMb),
      total_storage_mb: round(b.totalStorageMb),
      current_ad_id: b.currentAdId ?? null,
      wifi_ssid: b.wifiSsid ?? null,
      wifi_rssi: b.wifiRssi ?? null,
      last_error: lastError,
    };
    await query(
      `INSERT INTO heartbeats (device_id, received_at, app_version, uptime_sec, free_storage_mb, total_storage_mb,
         current_ad_id, wifi_ssid, wifi_rssi, last_error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.device.id, now, ...Object.values(hb)],
    );
    await markSeen(
      req.device,
      {
        ...hb,
        last_manifest_version: b.manifestVersion ?? null,
        device_owner: b.deviceOwner == null ? undefined : b.deviceOwner ? 1 : 0,
        standby: b.standby == null ? undefined : b.standby ? 1 : 0,
        ip_address: b.ipAddress === undefined ? undefined : b.ipAddress,
        wifi_scan: b.wifiScan == null ? undefined : JSON.stringify(b.wifiScan),
      },
      now,
    );
    const built = await loadManifest(req.device.id, now);
    res.json({ manifestVersion: built.version, commands: await deliverCommands(req.device.id, now) });
  }),
);

// The TV used its one-time admin code: issue the next one.
r.post(
  '/exit-code/used',
  ah(async (req, res) => {
    const b = parse(z.object({ hash: z.string().regex(/^[0-9a-fA-F]{64}$/) }), req.body);
    await consumeExitCode(req.device.id, b.hash);
    res.json({ ok: true }); // idempotent: a repeated report changes nothing
  }),
);

r.get(
  '/commands',
  ah(async (req, res) => {
    const now = new Date();
    await markSeen(req.device, {}, now);
    const built = await loadManifest(req.device.id, now);
    res.json({ manifestVersion: built.version, commands: await deliverCommands(req.device.id, now) });
  }),
);

r.post(
  '/commands/:id/result',
  ah(async (req, res) => {
    const id = idParam(req);
    const b = parse(
      z.object({ status: z.enum(['done', 'failed']), result: z.record(z.any()).nullish() }),
      req.body,
    );
    const upd = await query(
      `UPDATE commands SET status = ?, result = ?, completed_at = ?
       WHERE id = ? AND device_id = ? AND status IN ('pending','sent')`,
      [b.status, b.result == null ? null : JSON.stringify(b.result), new Date(), id, req.device.id],
    );
    if (!upd.affectedRows && !(await one('SELECT id FROM commands WHERE id = ? AND device_id = ?', [id, req.device.id]))) {
      throw notFound('Command');
    }
    // Never keep a Wi-Fi password once the screen has dealt with the command.
    const done = await one('SELECT type, payload FROM commands WHERE id = ? AND device_id = ?', [id, req.device.id]);
    if (done?.type === 'set_wifi') {
      await query('UPDATE commands SET payload = ? WHERE id = ?', [JSON.stringify(scrubWifi(done)), id]);
    }
    // A requested Wi-Fi scan: store the list right away so the dashboard sees it without waiting for a heartbeat.
    if (done?.type === 'scan_wifi' && b.status === 'done' && Array.isArray(b.result?.networks)) {
      const nets = b.result.networks
        .filter((n) => n && typeof n.ssid === 'string' && n.ssid && Number.isFinite(n.rssi))
        .slice(0, 40)
        .map((n) => ({ ssid: n.ssid.slice(0, 64), rssi: Math.max(-200, Math.min(0, Math.round(n.rssi))) }));
      await query('UPDATE devices SET wifi_scan = ? WHERE id = ?', [JSON.stringify(nets), req.device.id]);
    }
    // Older players don't report device owner in heartbeats; a refused reboot tells us.
    if (b.status === 'failed' && /device owner/i.test(String(b.result?.error ?? ''))) {
      await query('UPDATE devices SET device_owner = 0 WHERE id = ?', [req.device.id]);
    }
    res.json({ ok: true }); // idempotent for already-completed commands
  }),
);

const playLogSchema = z.object({
  logs: z
    .array(
      z.object({
        id: z.string().uuid(),
        adId: z.number().int().positive(),
        startedAt: z.string().datetime({ offset: true }),
        durationMs: z.number().int().nonnegative().max(24 * 3600 * 1000),
        completed: z.boolean(),
      }),
    )
    .max(500),
});

r.post(
  '/play-logs',
  ah(async (req, res) => {
    const { logs } = parse(playLogSchema, req.body);
    if (logs.length) {
      const adIds = [...new Set(logs.map((l) => l.adId))];
      const known = new Set((await query('SELECT id FROM ads WHERE id IN (?)', [inList(adIds)])).map((a) => a.id));
      const rows = logs
        .filter((l) => known.has(l.adId)) // unknown ads are acknowledged but dropped
        .map((l) => [req.device.id, l.adId, l.id.toLowerCase(), new Date(l.startedAt), l.durationMs, l.completed ? 1 : 0]);
      if (rows.length) {
        await query(
          `INSERT IGNORE INTO play_logs (device_id, ad_id, client_log_id, started_at, duration_ms, completed) VALUES ?`,
          [rows],
        );
      }
      // Trial (one-shot) ads auto-archive after their first play; their lead is marked 'played'.
      const oneShots = await query("SELECT id FROM ads WHERE id IN (?) AND one_shot = 1 AND status = 'ready'", [inList(adIds)]);
      if (oneShots.length) {
        const ids = oneShots.map((a) => a.id);
        await query("UPDATE ads SET status = 'archived', active = 0 WHERE id IN (?)", [inList(ids)]);
        await query("UPDATE submissions SET status = 'played', played_at = ? WHERE ad_id IN (?) AND status = 'approved'", [
          new Date(),
          inList(ids),
        ]);
      }
    }
    res.json({ accepted: logs.length });
  }),
);

r.post(
  '/screenshot',
  express.raw({ type: ['image/jpeg', 'application/octet-stream'], limit: '5mb' }),
  ah(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw badRequest('Expected an image/jpeg body');
    const key = `screenshots/${req.device.id}.jpg`;
    await putObject(key, req.body, 'image/jpeg');
    await query('UPDATE devices SET screenshot_key = ?, screenshot_at = ? WHERE id = ?', [key, new Date(), req.device.id]);
    res.json({ ok: true });
  }),
);

r.get(
  '/app-update',
  ah(async (req, res) => {
    const { releaseId } = parse(z.object({ releaseId: z.coerce.number().int().positive().optional() }), req.query);
    const rel = releaseId
      ? await one(`SELECT * FROM app_releases WHERE id = ? AND status = 'ready'`, [releaseId])
      : await one(`SELECT * FROM app_releases WHERE status = 'ready' ORDER BY version_code DESC LIMIT 1`);
    if (!rel) throw notFound('Release');
    res.json({
      versionCode: rel.version_code,
      versionName: rel.version_name,
      url: await presignGet(rel.s3_key, 6 * 3600),
      sha256: rel.sha256,
      sizeBytes: Number(rel.size_bytes),
    });
  }),
);

export default r;
