import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound, badRequest } from '../lib/http.js';
import { mapRelease } from '../mappers.js';
import { presignPut, hashObject, deleteObject } from '../storage.js';
import { conflict } from '../lib/http.js';

const r = Router();
export const APK_MIME = 'application/vnd.android.package-archive';

const get = async (id) => {
  const row = await one('SELECT * FROM app_releases WHERE id = ?', [id]);
  if (!row) throw notFound('Release');
  return row;
};

r.get(
  '/',
  ah(async (_req, res) => {
    const rows = await query('SELECT * FROM app_releases ORDER BY version_code DESC');
    res.json({ items: rows.map(mapRelease) });
  }),
);

const uploadSchema = z.object({
  versionCode: z.number().int().positive(),
  versionName: z.string().trim().min(1).max(64),
  sizeBytes: z.number().int().positive(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

r.post(
  '/upload-url',
  ah(async (req, res) => {
    const b = parse(uploadSchema, req.body);
    if (b.sizeBytes > config.maxUploadBytes) throw badRequest('APK exceeds the size limit');
    const existing = await one('SELECT id, status FROM app_releases WHERE version_code = ?', [b.versionCode]);
    if (existing?.status === 'ready') throw badRequest(`versionCode ${b.versionCode} already released`);

    const key = `releases/${b.versionCode}-${randomUUID()}.apk`;
    let releaseId;
    if (existing) {
      // Retry of an unfinished upload: reuse the row with a fresh key.
      releaseId = existing.id;
      await updateById('app_releases', releaseId, {
        version_name: b.versionName,
        size_bytes: b.sizeBytes,
        s3_key: key,
        notes: b.notes ?? null,
      });
    } else {
      const ins = await query(
        'INSERT INTO app_releases (version_code, version_name, size_bytes, s3_key, notes) VALUES (?, ?, ?, ?, ?)',
        [b.versionCode, b.versionName, b.sizeBytes, key, b.notes ?? null],
      );
      releaseId = ins.insertId;
    }
    res.status(201).json({ releaseId, uploadUrl: await presignPut(key, APK_MIME), headers: { 'Content-Type': APK_MIME } });
  }),
);

r.post(
  '/:id/complete',
  ah(async (req, res) => {
    const id = idParam(req);
    const rel = await get(id);
    if (rel.status !== 'ready') {
      const obj = await hashObject(rel.s3_key);
      if (!obj) throw badRequest('APK not found in storage; upload it before calling complete');
      await updateById('app_releases', id, { sha256: obj.sha256, size_bytes: obj.size, status: 'ready' });
    }
    res.json(mapRelease(await get(id)));
  }),
);

// Delete an old release (and its APK file). The newest ready release stays: it is what auto-update and
// "Latest release" point at. Unfinished uploads can always be removed.
r.delete(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const rel = await get(id);
    if (rel.status === 'ready') {
      const newest = await one("SELECT id FROM app_releases WHERE status = 'ready' ORDER BY version_code DESC LIMIT 1");
      if (newest?.id === rel.id) throw conflict('This is the newest release, screens update to it. Upload a newer one first.');
    }
    await deleteObject(rel.s3_key).catch(() => {});
    await query('DELETE FROM app_releases WHERE id = ?', [id]);
    res.status(204).end();
  }),
);

export default r;
