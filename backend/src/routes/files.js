// Serves signed upload/download URLs for STORAGE_DRIVER=local (files on disk) and
// STORAGE_DRIVER=database (files in the stored_files table) — a stand-in for S3 presigned URLs.
import { Router } from 'express';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { localPath, verifyLocal, getStoredFile, putStoredFile } from '../storage.js';

const router = Router();
const inDatabase = config.storage.driver === 'database';

/** Verified storage key for this signed request, or null. */
function signedKey(req, method) {
  let key;
  try {
    key = req.path.slice(1).split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
  if (!verifyLocal(method, key, req.query.exp, req.query.sig)) return null;
  // Same key rules for both drivers: nothing that would escape the storage root on disk.
  return localPath(key) ? key : null;
}

const deny = (res) => res.status(403).json({ error: { code: 'forbidden', message: 'Invalid or expired URL' } });
const notFound = (res) => res.status(404).json({ error: { code: 'not_found', message: 'File not found' } });
const tooLarge = (res, err) => res.status(413).json({ error: { code: 'bad_request', message: err.message } });

function sizeLimit() {
  let size = 0;
  return new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > config.maxUploadBytes) cb(Object.assign(new Error('File too large'), { status: 413 }));
      else cb(null, chunk);
    },
  });
}

/** Sends a buffer, honouring a single "Range: bytes=a-b" header (video seeking in browsers). */
function sendBuffer(req, res, buf, contentType) {
  res.set({ 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400' });
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.get('range') || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : buf.length - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : buf.length - 1;
    start = Math.max(0, start);
    end = Math.min(end, buf.length - 1);
    if (start > end) return res.status(416).set('Content-Range', `bytes */${buf.length}`).end();
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${buf.length}`);
    return res.end(buf.subarray(start, end + 1));
  }
  res.end(buf);
}

router.get('/*', async (req, res, next) => {
  const key = signedKey(req, 'GET');
  if (!key) return deny(res);
  if (inDatabase) {
    try {
      const row = await getStoredFile(key);
      if (!row) return notFound(res);
      return sendBuffer(req, res, row.content, row.content_type);
    } catch (err) {
      return next(err);
    }
  }
  // sendFile handles Range requests (video seeking) and Content-Type by extension.
  res.sendFile(localPath(key), { maxAge: '1d' }, (err) => {
    if (err && !res.headersSent) {
      if (err.code === 'ENOENT') notFound(res);
      else next(err);
    }
  });
});

router.put('/*', async (req, res, next) => {
  const key = signedKey(req, 'PUT');
  if (!key) return deny(res);

  if (inDatabase) {
    const chunks = [];
    try {
      await pipeline(req, sizeLimit(), async (source) => {
        for await (const chunk of source) chunks.push(chunk);
      });
      await putStoredFile(key, Buffer.concat(chunks), req.get('content-type'));
      return res.status(200).end();
    } catch (err) {
      if (err.status === 413) return tooLarge(res, err);
      return next(err);
    }
  }

  const file = localPath(key);
  const tmp = `${file}.${randomUUID()}.part`;
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await pipeline(req, sizeLimit(), createWriteStream(tmp));
    await rename(tmp, file);
    res.status(200).end();
  } catch (err) {
    await unlink(tmp).catch(() => {});
    if (err.status === 413) return tooLarge(res, err);
    next(err);
  }
});

export default router;
