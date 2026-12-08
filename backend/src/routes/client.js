// Client portal API (/api/v1/client): an advertiser's own logins upload ads for review, follow their
// approval status and see proof-of-play for their ads. Every route is pinned to req.client.advertiserId
// (set by clientAuth), so a client can never see or change another advertiser's data.
import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, conflict } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { AD_SELECT, mapAd } from '../mappers.js';
import { startUpload, completeUpload } from './ads.js';
import { reportsRouter } from './reports.js';
import { buildGroupedQuery, normalizeRows } from '../services/reports.js';
import { sendAlert } from '../alerts.js';

const r = Router();

/** 'YYYY-MM-DD' (UTC) n days before today; reports use UTC dates. */
const utcDay = (daysBack = 0) => new Date(Date.now() - daysBack * 86_400_000).toISOString().slice(0, 10);

r.get(
  '/me',
  ah(async (req, res) => {
    const u = await one('SELECT id, name, email FROM users WHERE id = ?', [req.user.id]);
    const adv = await one('SELECT id, name, code FROM advertisers WHERE id = ?', [req.client.advertiserId]);
    res.json({ user: u, advertiser: adv });
  }),
);

/** Screens a client may request (active ones), with their location. */
r.get(
  '/screens',
  ah(async (_req, res) => {
    const rows = await query(
      `SELECT d.id, d.name, v.name AS venue_name, v.city
       FROM devices d LEFT JOIN venues v ON v.id = d.venue_id
       WHERE d.status = 'active' ORDER BY v.name, d.name`,
    );
    res.json({ items: rows.map((d) => ({ id: d.id, name: d.name, venueName: d.venue_name ?? null, city: d.city ?? null })) });
  }),
);

/** The client's view of an ad: no internal scheduling knobs, screens resolved to names. */
const clientAd = (ad, screenNames, plays) => ({
  id: ad.id,
  refCode: ad.refCode,
  title: ad.title,
  type: ad.type,
  url: ad.url,
  durationMs: ad.durationMs,
  defaultDurationMs: ad.defaultDurationMs,
  reviewStatus: ad.reviewStatus,
  reviewNote: ad.reviewNote,
  clientNote: ad.clientNote,
  reviewedAt: ad.reviewedAt,
  active: ad.run.active,
  startDate: ad.run.startDate,
  endDate: ad.run.endDate,
  targetAll: ad.run.targetAll,
  screens: screenNames,
  plays30d: plays,
  createdAt: ad.createdAt,
});

r.get(
  '/ads',
  ah(async (req, res) => {
    const advertiserId = req.client.advertiserId;
    const rows = await query(
      `${AD_SELECT} WHERE a.advertiser_id = ? AND a.status = 'ready' ORDER BY a.created_at DESC LIMIT 500`,
      [advertiserId],
    );
    const ads = await Promise.all(rows.map(mapAd));
    const devices = await query('SELECT id, name, group_id, venue_id FROM devices');
    const plays = new Map();
    const { sql, values } = buildGroupedQuery({ from: utcDay(29), to: utcDay(), groupBy: 'ad', advertiserId });
    for (const row of normalizeRows(await query(sql, values))) plays.set(Number(row.key), row.plays);

    const names = (run) => {
      if (run.targetAll) return [];
      const ids = new Set(run.deviceIds);
      for (const d of devices) {
        if (d.group_id && run.groupIds.includes(d.group_id)) ids.add(d.id);
        if (d.venue_id && run.venueIds.includes(d.venue_id)) ids.add(d.id);
      }
      return devices.filter((d) => ids.has(d.id)).map((d) => d.name);
    };
    res.json({ items: ads.map((ad) => clientAd(ad, names(ad.run), plays.get(ad.id) ?? 0)) });
  }),
);

const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  title: z.string().trim().min(1).max(255).optional(),
});

r.post(
  '/ads/upload-url',
  ah(async (req, res) => {
    const b = parse(uploadSchema, req.body);
    const target = await startUpload({ ...b, advertiserId: req.client.advertiserId }, req.user.id, { review: 'pending' });
    res.status(201).json(target);
  }),
);

/** The client's request: where and when they would like the ad to run. Staff can adjust it on review. */
const completeSchema = z.object({
  durationMs: z.number().int().positive().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(255).optional(),
  targetAll: z.boolean(),
  deviceIds: z.array(v.id).max(1000).default([]),
  startDate: v.dateStr.nullable().optional(),
  endDate: v.dateStr.nullable().optional(),
  note: z.string().trim().max(1000).optional(),
});

/** Load one of this client's ads (404 for anyone else's). */
async function ownAd(req) {
  const id = idParam(req);
  const ad = await one('SELECT id, status, review_status, title, ref_code FROM ads WHERE id = ? AND advertiser_id = ?', [
    id,
    req.client.advertiserId,
  ]);
  if (!ad) throw notFound('Ad');
  return ad;
}

r.post(
  '/ads/:id/complete',
  ah(async (req, res) => {
    const ad = await ownAd(req);
    const b = parse(completeSchema, req.body);
    const deviceIds = [...new Set(b.deviceIds)];
    if (!b.targetAll) {
      if (!deviceIds.length) throw badRequest('Choose at least one screen, or all screens');
      const n = await one("SELECT COUNT(*) AS n FROM devices WHERE id IN (?) AND status = 'active'", [deviceIds]);
      if (Number(n.n) !== deviceIds.length) throw badRequest('One or more screens are not available');
    }
    if (ad.status === 'uploading') {
      await completeUpload(
        ad.id,
        {
          durationMs: b.durationMs,
          width: b.width,
          height: b.height,
          title: b.title,
          run: {
            active: false, // nothing plays until staff approve it
            targetAll: b.targetAll,
            groupIds: [],
            venueIds: [],
            deviceIds: b.targetAll ? [] : deviceIds,
            startDate: b.startDate ?? null,
            endDate: b.endDate ?? null,
          },
        },
        { client_note: b.note || null },
      );
      const fresh = await one('SELECT ref_code, title FROM ads WHERE id = ?', [ad.id]);
      const adv = await one('SELECT name FROM advertisers WHERE id = ?', [req.client.advertiserId]);
      void sendAlert(
        `New ad to review: ${fresh.ref_code ?? fresh.title}`,
        `${adv?.name ?? 'A client'} uploaded "${fresh.title}" (${fresh.ref_code ?? `ad #${ad.id}`}) for review.`,
      );
    }
    const row = await one(`${AD_SELECT} WHERE a.id = ?`, [ad.id]);
    const mapped = await mapAd(row);
    res.json(clientAd(mapped, [], 0));
  }),
);

/** Withdraw an ad that is still waiting for review (or was rejected). Live ads are stopped by staff. */
r.delete(
  '/ads/:id',
  ah(async (req, res) => {
    const ad = await ownAd(req);
    if (ad.review_status === 'approved' && ad.status === 'ready') {
      throw conflict('This ad is approved. Contact us to stop or change it.');
    }
    await query("UPDATE ads SET status = 'archived', active = 0 WHERE id = ?", [ad.id]);
    res.status(204).end();
  }),
);

// Proof of play for this advertiser only (same API as the staff reports).
r.use('/reports', reportsRouter((req) => ({ advertiserId: req.client.advertiserId })));

export default r;
