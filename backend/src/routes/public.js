// Public, no-login endpoints behind the per-screen QR code: a business owner watching a screen
// scans it, fills this form and uploads one creative. Everything lands as a 'new' submission for
// the admin team to review; nothing plays on a screen until a staff member approves it.
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { query, one } from '../db.js';
import { ah, parse, badRequest, notFound } from '../lib/http.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { presignPut, hashObject, deleteObject, safeFilename } from '../storage.js';
import { logEvent } from '../data/submissions.js';

const r = Router();

// Trial creatives are small: images and short MP4 clips only, capped well under the admin limit so
// public uploads can't fill the database.
const CREATIVE_TYPES = { 'video/mp4': 'video', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image' };
const PUBLIC_MAX_BYTES = Math.min(config.maxUploadBytes, 60 * 1024 * 1024);
const MAX_VIDEO_MS = 60_000;

/** Resolve an enabled, non-disabled screen by its public submission token. */
async function screenForToken(token) {
  if (!token || token.length < 10 || token.length > 64) return null;
  const d = await one(
    `SELECT d.id, d.name, d.venue_id, d.status, d.submission_enabled, v.name AS venue_name
     FROM devices d LEFT JOIN venues v ON v.id = d.venue_id WHERE d.submission_token = ?`,
    [token],
  );
  if (!d || d.status === 'disabled' || d.submission_enabled === 0) return null;
  return d;
}

// Network size for the public landing page: counts only, no names or locations.
r.get(
  '/stats',
  ah(async (_req, res) => {
    const row = await one(
      `SELECT COUNT(*) AS screens, COUNT(DISTINCT d.venue_id) AS locations, COUNT(DISTINCT v.city) AS cities
       FROM devices d LEFT JOIN venues v ON v.id = d.venue_id WHERE d.status = 'active'`,
    );
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ screens: Number(row.screens), locations: Number(row.locations), cities: Number(row.cities) });
  }),
);

// What the form shows at the top ("Submit your ad for …"). No sensitive data.
r.get(
  '/screen/:token',
  ah(async (req, res) => {
    const d = await screenForToken(req.params.token);
    if (!d) throw notFound('Screen');
    res.json({
      screenName: d.name,
      venueName: d.venue_name ?? null,
      maxBytes: PUBLIC_MAX_BYTES,
      maxVideoSeconds: MAX_VIDEO_MS / 1000,
      accept: Object.keys(CREATIVE_TYPES),
    });
  }),
);

const perToken = rateLimit({ windowMs: 10 * 60 * 1000, max: 20 });

const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
});

// Step 1: reserve a draft submission and hand back a one-time signed URL to PUT the file to.
r.post(
  '/screen/:token/upload-url',
  perToken,
  ah(async (req, res) => {
    const d = await screenForToken(req.params.token);
    if (!d) throw notFound('Screen');
    const b = parse(uploadSchema, req.body);
    const type = CREATIVE_TYPES[b.mimeType];
    if (!type) throw badRequest(`Unsupported file type. Allowed: ${Object.keys(CREATIVE_TYPES).join(', ')}`);
    if (b.sizeBytes > PUBLIC_MAX_BYTES) throw badRequest(`File exceeds ${Math.round(PUBLIC_MAX_BYTES / 1048576)} MB limit`);

    const key = `submissions/${randomUUID()}/${safeFilename(b.filename)}`;
    const ins = await query(
      `INSERT INTO submissions (device_id, venue_id, contact_name, phone, creative_type, mime_type, s3_key, status, source_ip)
       VALUES (?, ?, '', '', ?, ?, ?, 'uploading', ?)`,
      [d.id, d.venue_id ?? null, type, b.mimeType, key, (req.ip || '').slice(0, 64)],
    );
    res.status(201).json({
      submissionId: ins.insertId,
      uploadUrl: await presignPut(key, b.mimeType),
      headers: { 'Content-Type': b.mimeType },
    });
  }),
);

const submitSchema = z.object({
  submissionId: z.number().int().positive(),
  contactName: z.string().trim().min(1).max(255),
  phone: z.string().trim().min(5).max(40),
  email: z.string().trim().email().max(255).optional().or(z.literal('')),
  companyName: z.string().trim().max(255).optional().or(z.literal('')),
  businessType: z.string().trim().max(255).optional().or(z.literal('')),
  durationMs: z.number().int().positive().max(MAX_VIDEO_MS).optional(),
});

// Step 2: confirm the upload happened and attach the contact details → status 'new' (lands in admin).
r.post(
  '/screen/:token/submit',
  perToken,
  ah(async (req, res) => {
    const d = await screenForToken(req.params.token);
    if (!d) throw notFound('Screen');
    const b = parse(submitSchema, req.body);
    const sub = await one('SELECT * FROM submissions WHERE id = ? AND device_id = ?', [b.submissionId, d.id]);
    if (!sub) throw notFound('Submission');
    if (sub.status !== 'uploading') throw badRequest('This submission was already sent');

    const obj = await hashObject(sub.s3_key);
    if (!obj) throw badRequest('Upload the creative before sending the form');
    if (obj.size > PUBLIC_MAX_BYTES) {
      await deleteObject(sub.s3_key).catch(() => {});
      await query("UPDATE submissions SET status = 'expired' WHERE id = ?", [sub.id]);
      throw badRequest('Uploaded file exceeds the size limit');
    }

    await query(
      `UPDATE submissions SET contact_name = ?, phone = ?, email = ?, company_name = ?, business_type = ?,
         size_bytes = ?, sha256 = ?, duration_ms = ?, status = 'new' WHERE id = ?`,
      [
        b.contactName,
        b.phone,
        b.email || null,
        b.companyName || null,
        b.businessType || null,
        obj.size,
        obj.sha256,
        sub.creative_type === 'video' ? b.durationMs ?? null : null,
        sub.id,
      ],
    );
    await logEvent(sub.id, null, 'submitted', `From ${b.contactName}${b.companyName ? ` (${b.companyName})` : ''}`);
    res.status(201).json({ ok: true, id: sub.id });
  }),
);

export default r;
