import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { query, one, tx, updateById } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, conflict } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { AD_SELECT, mapAd } from '../mappers.js';
import { presignPut, hashObject, deleteObject, safeFilename } from '../storage.js';
import { daysToMask, maskToDays, timeToDb, timeFromDb } from '../services/runRules.js';
import { TARGETS_DEVICE_SQL } from '../data/manifest.js';
import { screenVenueIds, AD_IN_VENUES_SQL } from '../lib/scope.js';
import { assignAdRef } from '../services/adRefs.js';

const r = Router();

export const MIME_TYPES = {
  'video/mp4': 'video',
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
};

export const getAd = async (id) => {
  const row = await one(`${AD_SELECT} WHERE a.id = ?`, [id]);
  if (!row) throw notFound('Ad');
  return mapAd(row);
};

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(64)
  .regex(/^[^,]+$/, 'tags cannot contain commas');

// ---- upload ----
const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  title: z.string().trim().min(1).max(255).optional(),
  advertiserId: v.optId,
});

async function assertAdvertiser(id) {
  if (id && !(await one('SELECT id FROM advertisers WHERE id = ?', [id]))) throw badRequest('Advertiser not found');
}

/**
 * Create an 'uploading' ad row and a presigned PUT URL for its file. Shared with the client portal,
 * whose uploads start with review 'pending'.
 */
export async function startUpload(b, userId, { review = 'approved' } = {}) {
  const type = MIME_TYPES[b.mimeType];
  if (!type) throw badRequest(`Unsupported file type ${b.mimeType}. Allowed: ${Object.keys(MIME_TYPES).join(', ')}`);
  if (b.sizeBytes > config.maxUploadBytes) {
    throw badRequest(`File exceeds ${Math.round(config.maxUploadBytes / 1048576)} MB limit`);
  }
  await assertAdvertiser(b.advertiserId);
  const key = `ads/${randomUUID()}/${safeFilename(b.filename)}`;
  const title = b.title ?? b.filename.replace(/\.[^.]+$/, '');
  const ins = await query(
    `INSERT INTO ads (title, type, mime_type, size_bytes, s3_key, status, uploaded_by, advertiser_id, review_status)
     VALUES (?, ?, ?, ?, ?, 'uploading', ?, ?, ?)`,
    [title, type, b.mimeType, b.sizeBytes, key, userId, b.advertiserId ?? null, review],
  );
  return {
    adId: ins.insertId,
    uploadUrl: await presignPut(key, b.mimeType),
    headers: { 'Content-Type': b.mimeType },
  };
}

r.post(
  '/upload-url',
  ah(async (req, res) => {
    res.status(201).json(await startUpload(parse(uploadSchema, req.body), req.user.id));
  }),
);

// ---- shared: metadata + run rules (used by complete and PATCH) ----
const runSchema = z
  .object({
    active: z.boolean(),
    priority: z.number().int().min(1).max(10),
    playsPerLoop: z.number().int().min(1).max(10),
    startDate: v.dateStr.nullable(),
    endDate: v.dateStr.nullable(),
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    startTime: v.timeStr.nullable(),
    endTime: v.timeStr.nullable(),
    targetAll: z.boolean(),
    groupIds: z.array(v.id).max(500),
    venueIds: z.array(v.id).max(500),
    deviceIds: z.array(v.id).max(5000),
  })
  .partial();

const metaFields = {
  title: z.string().trim().min(1).max(255).optional(),
  advertiserId: v.optId,
  defaultDurationMs: z.number().int().min(1000).max(3_600_000).optional(),
  run: runSchema.optional(),
};

/**
 * Validate (outside the transaction) and return a function that writes title/advertiser/campaign/
 * duration/run inside a transaction. Throws 400 on invalid input before anything is written.
 */
export async function prepareMeta(id, b) {
  const run = b.run ? await mergeRun(id, b.run) : null;
  let advertiserId = b.advertiserId;
  if (b.campaignId) {
    const c = await one('SELECT advertiser_id FROM campaigns WHERE id = ?', [b.campaignId]);
    if (!c) throw badRequest('Campaign not found');
    advertiserId = c.advertiser_id; // keep ad/advertiser consistent with its campaign
  } else {
    await assertAdvertiser(advertiserId);
  }
  return async (q) => {
    await updateById(
      'ads',
      id,
      { title: b.title, advertiser_id: advertiserId, campaign_id: b.campaignId, default_duration_ms: b.defaultDurationMs },
      q,
    );
    if (!run) return;
    await updateById(
      'ads',
      id,
      {
        active: run.active ? 1 : 0,
        priority: run.priority,
        plays_per_loop: run.playsPerLoop,
        run_start_date: run.startDate,
        run_end_date: run.endDate,
        days_mask: daysToMask(run.days),
        start_time: run.startTime ? timeToDb(run.startTime) : null,
        end_time: run.endTime ? timeToDb(run.endTime) : null,
        target_all: run.targetAll ? 1 : 0,
      },
      q,
    );
    await q('DELETE FROM ad_targets WHERE ad_id = ?', [id]);
    const targets = run.targetAll
      ? []
      : [
          ...run.venueIds.map((x) => [id, null, null, x]),
          ...run.groupIds.map((g) => [id, g, null, null]),
          ...run.deviceIds.map((d) => [id, null, d, null]),
        ];
    if (targets.length) await q('INSERT INTO ad_targets (ad_id, group_id, device_id, venue_id) VALUES ?', [targets]);
  };
}

// Optional title/advertiser/duration/run are saved together with `ready`, so an ad is never live
// before its settings are applied.
const completeSchema = z.object({
  durationMs: z.number().int().positive().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  ...metaFields,
});

/**
 * Finish an upload: verify the stored file, save settings and mark the ad ready in one transaction.
 * `extra` adds columns to that final update (the client portal sets its review fields there).
 */
export async function completeUpload(id, b, extra = {}) {
  const ad = await one('SELECT * FROM ads WHERE id = ?', [id]);
  if (!ad) throw notFound('Ad');
  if (ad.status === 'ready') return;
  if (ad.status !== 'uploading') throw conflict('Ad is archived');

  const writeMeta = await prepareMeta(id, b);
  const obj = await hashObject(ad.s3_key);
  if (!obj) throw badRequest('Uploaded file not found in storage; upload it before calling complete');
  if (obj.size > config.maxUploadBytes) {
    await deleteObject(ad.s3_key).catch(() => {});
    throw badRequest('Uploaded file exceeds the size limit');
  }
  await tx(async (q) => {
    await writeMeta(q);
    await updateById(
      'ads',
      id,
      {
        sha256: obj.sha256,
        size_bytes: obj.size,
        duration_ms: ad.type === 'video' ? b.durationMs ?? null : null, // dashboard reads it from <video> metadata
        width: b.width ?? null,
        height: b.height ?? null,
        status: 'ready',
        ...extra,
      },
      q,
    );
    await assignAdRef(q, id); // ELB-<ADVERTISER>-<NNN>, locked once given
  });
}

r.post(
  '/:id/complete',
  ah(async (req, res) => {
    const id = idParam(req);
    await completeUpload(id, parse(completeSchema, req.body));
    res.json(await getAd(id));
  }),
);

// ---- read ----
const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(['video', 'image']).optional(),
  tag: z.string().trim().toLowerCase().max(64).optional(),
  advertiserId: v.qId,
  campaignId: v.qId,
  status: z.enum(['uploading', 'ready', 'archived']).optional(),
  active: z.enum(['true', 'false']).optional(),
  deviceId: v.qId,
  review: z.enum(['pending', 'approved', 'rejected']).optional(),
});

r.get(
  '/',
  ah(async (req, res) => {
    const f = parse(listSchema, req.query);
    const where = [];
    const vals = [];
    const add = (sql, ...p) => {
      where.push(sql);
      vals.push(...p);
    };
    if (f.status) add('a.status = ?', f.status);
    else add("a.status <> 'archived'");
    if (f.q) add('(a.title LIKE ? OR a.ref_code LIKE ?)', `%${f.q}%`, `%${f.q}%`);
    if (f.type) add('a.type = ?', f.type);
    if (f.advertiserId) add('a.advertiser_id = ?', f.advertiserId);
    if (f.campaignId) add('a.campaign_id = ?', f.campaignId);
    if (f.active) add('a.active = ?', f.active === 'true' ? 1 : 0);
    if (f.review) add('a.review_status = ?', f.review);
    if (f.deviceId) {
      const d = await one('SELECT group_id, venue_id FROM devices WHERE id = ?', [f.deviceId]);
      if (!d) throw notFound('Device');
      add(TARGETS_DEVICE_SQL, f.deviceId, d.group_id ?? -1, d.venue_id ?? -1);
    }
    const scope = await screenVenueIds(req.user);
    if (scope) add(AD_IN_VENUES_SQL, scope, scope, scope);
    if (f.tag) add('EXISTS (SELECT 1 FROM ad_tags x JOIN tags t ON t.id = x.tag_id WHERE x.ad_id = a.id AND t.name = ?)', f.tag);
    const rows = await query(`${AD_SELECT} WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC LIMIT 1000`, vals);
    res.json({ items: await Promise.all(rows.map(mapAd)) });
  }),
);

r.get(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const scope = await screenVenueIds(req.user);
    if (scope && !(await one(`SELECT a.id FROM ads a WHERE a.id = ? AND ${AD_IN_VENUES_SQL}`, [id, scope, scope, scope]))) throw notFound('Ad');
    res.json(await getAd(id));
  }),
);

// ---- update ----
const patchSchema = z.object({
  ...metaFields,
  tags: z.array(tag).max(50).optional(),
  campaignId: v.optId,
});

/** Merge a partial run into the stored one and validate cross-field rules. Returns full run or throws. */
async function mergeRun(adId, patch) {
  const row = await one(
    `SELECT a.*,
       (SELECT GROUP_CONCAT(group_id) FROM ad_targets WHERE ad_id = a.id AND group_id IS NOT NULL) AS g,
       (SELECT GROUP_CONCAT(venue_id) FROM ad_targets WHERE ad_id = a.id AND venue_id IS NOT NULL) AS vn,
       (SELECT GROUP_CONCAT(device_id) FROM ad_targets WHERE ad_id = a.id AND device_id IS NOT NULL) AS d
     FROM ads a WHERE a.id = ?`,
    [adId],
  );
  const ids = (s) => (s ? String(s).split(',').map(Number) : []);
  const cur = {
    active: !!row.active,
    priority: row.priority,
    playsPerLoop: row.plays_per_loop,
    startDate: row.run_start_date ?? null,
    endDate: row.run_end_date ?? null,
    days: maskToDays(row.days_mask),
    startTime: timeFromDb(row.start_time),
    endTime: timeFromDb(row.end_time),
    targetAll: !!row.target_all,
    groupIds: ids(row.g),
    venueIds: ids(row.vn),
    deviceIds: ids(row.d),
  };
  const run = { ...cur, ...Object.fromEntries(Object.entries(patch).filter(([, val]) => val !== undefined)) };
  if ((run.startTime == null) !== (run.endTime == null)) throw badRequest('Set both start and end time, or neither');
  if (run.startDate && run.endDate && run.startDate > run.endDate) throw badRequest('Start date must be on or before end date');
  run.groupIds = [...new Set(run.groupIds)];
  run.deviceIds = [...new Set(run.deviceIds)];
  run.venueIds = [...new Set(run.venueIds)];
  if (!run.targetAll && !run.groupIds.length && !run.deviceIds.length && !run.venueIds.length) {
    throw badRequest('Choose at least one venue, screen or group, or target all screens');
  }
  if (run.venueIds.length) {
    const n = await one('SELECT COUNT(*) AS n FROM venues WHERE id IN (?)', [run.venueIds]);
    if (Number(n.n) !== run.venueIds.length) throw badRequest('One or more venues not found');
  }
  if (run.groupIds.length) {
    const n = await one('SELECT COUNT(*) AS n FROM device_groups WHERE id IN (?)', [run.groupIds]);
    if (Number(n.n) !== run.groupIds.length) throw badRequest('One or more groups not found');
  }
  if (run.deviceIds.length) {
    const n = await one('SELECT COUNT(*) AS n FROM devices WHERE id IN (?)', [run.deviceIds]);
    if (Number(n.n) !== run.deviceIds.length) throw badRequest('One or more screens not found');
  }
  return run;
}

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    await getAd(id);
    const b = parse(patchSchema, req.body);
    const writeMeta = await prepareMeta(id, b);

    await tx(async (q) => {
      await writeMeta(q);
      await assignAdRef(q, id); // first time it gets an advertiser
      if (b.tags) {
        const tags = [...new Set(b.tags)];
        await q('DELETE FROM ad_tags WHERE ad_id = ?', [id]);
        if (tags.length) {
          await q('INSERT IGNORE INTO tags (name) VALUES ?', [tags.map((t) => [t])]);
          const tagRows = await q('SELECT id FROM tags WHERE name IN (?)', [tags]);
          await q('INSERT INTO ad_tags (ad_id, tag_id) VALUES ?', [tagRows.map((t) => [id, t.id])]);
        }
      }
    });
    res.json(await getAd(id));
  }),
);

// ---- review of client uploads ----
r.post(
  '/:id/approve',
  ah(async (req, res) => {
    const id = idParam(req);
    if ((await getAd(id)).status !== 'ready') throw conflict('Only uploaded ads can be approved');
    await query(
      "UPDATE ads SET review_status = 'approved', review_note = NULL, active = 1, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
      [req.user.id, new Date(), id],
    );
    res.json(await getAd(id));
  }),
);

const rejectSchema = z.object({ reason: z.string().trim().min(1, 'Give the client a reason').max(1000) });

r.post(
  '/:id/reject',
  ah(async (req, res) => {
    const id = idParam(req);
    if ((await getAd(id)).status !== 'ready') throw conflict('Only uploaded ads can be rejected');
    const { reason } = parse(rejectSchema, req.body);
    await query(
      "UPDATE ads SET review_status = 'rejected', review_note = ?, active = 0, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
      [reason, req.user.id, new Date(), id],
    );
    res.json(await getAd(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    await getAd(id);
    await query("UPDATE ads SET status = 'archived', active = 0 WHERE id = ?", [id]);
    res.status(204).end();
  }),
);

export default r;

// ---- /tags ----
export const tagsRouter = Router();
tagsRouter.get(
  '/',
  ah(async (_req, res) => {
    const rows = await query('SELECT name FROM tags WHERE EXISTS (SELECT 1 FROM ad_tags x WHERE x.tag_id = tags.id) ORDER BY name');
    res.json({ items: rows.map((t) => t.name) });
  }),
);
