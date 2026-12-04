// Serves signed upload/download URLs for STORAGE_DRIVER=local (stand-in for S3 presigned URLs).
import { Router } from 'express';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { localPath, verifyLocal } from '../storage.js';

const router = Router();

function resolve(req, method) {
  let key;
  try {
    key = req.path.slice(1).split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
  if (!verifyLocal(method, key, req.query.exp, req.query.sig)) return null;
  return localPath(key);
}

const deny = (res) => res.status(403).json({ error: { code: 'forbidden', message: 'Invalid or expired URL' } });

router.get('/*', (req, res, next) => {
  const file = resolve(req, 'GET');
  if (!file) return deny(res);
  // sendFile handles Range requests (video seeking) and Content-Type by extension.
  res.sendFile(file, { maxAge: '1d' }, (err) => {
    if (err && !res.headersSent) {
      if (err.code === 'ENOENT') res.status(404).json({ error: { code: 'not_found', message: 'File not found' } });
      else next(err);
    }
  });
});

router.put('/*', async (req, res, next) => {
  const file = resolve(req, 'PUT');
  if (!file) return deny(res);
  const tmp = `${file}.${randomUUID()}.part`;
  let size = 0;
  const limit = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > config.maxUploadBytes) cb(Object.assign(new Error('File too large'), { status: 413 }));
      else cb(null, chunk);
    },
  });
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await pipeline(req, limit, createWriteStream(tmp));
    await rename(tmp, file);
    res.status(200).end();
  } catch (err) {
    await unlink(tmp).catch(() => {});
    if (err.status === 413) return res.status(413).json({ error: { code: 'bad_request', message: err.message } });
    next(err);
  }
});

export default router;
