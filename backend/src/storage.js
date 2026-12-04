import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';
import { requestBaseUrl } from './lib/requestContext.js';

const DRIVERS = ['local', 'database', 's3'];
if (!DRIVERS.includes(config.storage.driver)) {
  throw new Error(`STORAGE_DRIVER must be one of ${DRIVERS.join(', ')}; got "${config.storage.driver}"`);
}
/** local and database both use backend-signed /files URLs; s3 uses presigned S3 URLs. */
const isLocal = config.storage.driver !== 's3';
export const servesFiles = isLocal;

/** Streams an async-iterable body once to compute SHA-256 and size. */
async function hashStream(body) {
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of body) {
    hash.update(chunk);
    size += chunk.length;
  }
  return { sha256: hash.digest('hex'), size };
}

// ───────────────────────────── Local disk driver ─────────────────────────────

export const localRoot = path.resolve(config.storage.localDir);

/** Absolute path for a key, or null if the key escapes the storage root. */
export function localPath(key) {
  const p = path.resolve(localRoot, ...String(key).split('/'));
  return p.startsWith(localRoot + path.sep) ? p : null;
}

const encodeKey = (key) => key.split('/').map(encodeURIComponent).join('/');

export function signLocal(method, key, exp) {
  return createHmac('sha256', config.jwtSecret).update(`${method}\n${key}\n${exp}`).digest('base64url');
}

/** Validates a signed local URL. `exp` is a unix timestamp (seconds). */
export function verifyLocal(method, key, exp, sig, nowSec = Math.floor(Date.now() / 1000)) {
  if (!sig || !/^\d+$/.test(String(exp)) || Number(exp) < nowSec) return false;
  const a = Buffer.from(signLocal(method, key, exp));
  const b = Buffer.from(String(sig));
  return a.length === b.length && timingSafeEqual(a, b);
}

function localUrl(method, key, expiresIn) {
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const base = config.storage.publicBaseUrl ?? requestBaseUrl() ?? `http://localhost:${config.port}`;
  return `${base}/files/${encodeKey(key)}?exp=${exp}&sig=${signLocal(method, key, exp)}`;
}

const local = {
  presignPut: async (key, _contentType, expiresIn) => localUrl('PUT', key, expiresIn),
  presignGet: async (key, expiresIn) => localUrl('GET', key, expiresIn),
  async hashObject(key) {
    const p = localPath(key);
    if (!p) return null;
    try {
      return await hashStream(createReadStream(p));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  },
  async putObject(key, body) {
    const p = localPath(key);
    if (!p) throw new Error('Invalid storage key');
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  },
  async deleteObject(key) {
    const p = localPath(key);
    if (!p) return;
    await unlink(p).catch((err) => {
      if (err.code !== 'ENOENT') throw err;
    });
  },
};

// ───────────────────────────── Database driver ─────────────────────────────
// Files live in the stored_files table (BYTEA / LONGBLOB): for hosts with no persistent disk and no
// object storage, e.g. Render's free plan. Whole files are held in memory, so keep MAX_UPLOAD_MB modest.

const dbModule = () => import('./db.js');

export async function getStoredFile(key) {
  const { one } = await dbModule();
  return one('SELECT content_type, size_bytes, content FROM stored_files WHERE file_key = ?', [key]);
}

export async function putStoredFile(key, body, contentType) {
  const { tx } = await dbModule();
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  await tx(async (q) => {
    await q('DELETE FROM stored_files WHERE file_key = ?', [key]);
    await q('INSERT INTO stored_files (file_key, content_type, size_bytes, content) VALUES (?, ?, ?, ?)', [
      key,
      contentType || 'application/octet-stream',
      buf.length,
      buf,
    ]);
  });
}

const database = {
  presignPut: local.presignPut,
  presignGet: local.presignGet,
  async hashObject(key) {
    const row = await getStoredFile(key);
    if (!row) return null;
    return { sha256: createHash('sha256').update(row.content).digest('hex'), size: row.content.length };
  },
  putObject: (key, body, contentType) => putStoredFile(key, body, contentType),
  async deleteObject(key) {
    const { query } = await dbModule();
    await query('DELETE FROM stored_files WHERE file_key = ?', [key]);
  },
};

// ───────────────────────────── S3 / MinIO driver ─────────────────────────────

function createS3Driver() {
  const base = {
    region: config.s3.region,
    forcePathStyle: config.s3.forcePathStyle,
    // Don't add CRC checksums to presigned URLs: browsers/MinIO would have to send matching headers.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  };
  /** Server-side client (may use an internal endpoint, e.g. http://minio:9000). */
  const s3 = new S3Client({ ...base, endpoint: config.s3.endpoint ?? undefined });
  /** Client used only for presigning: URLs must be signed for the host browsers/screens will use. */
  const presigner = new S3Client({ ...base, endpoint: config.s3.publicEndpoint ?? config.s3.endpoint ?? undefined });
  const Bucket = config.s3.bucket;

  return {
    presignPut: (key, contentType, expiresIn) =>
      getSignedUrl(presigner, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), { expiresIn }),
    presignGet: (key, expiresIn) => getSignedUrl(presigner, new GetObjectCommand({ Bucket, Key: key }), { expiresIn }),
    async hashObject(key) {
      let res;
      try {
        res = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
      } catch (err) {
        if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return null;
        throw err;
      }
      return hashStream(res.Body);
    },
    putObject: (key, body, contentType) =>
      s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType })),
    deleteObject: (key) => s3.send(new DeleteObjectCommand({ Bucket, Key: key })),
  };
}

const driver = { local, database, s3: null }[config.storage.driver] ?? createS3Driver();

// ───────────────────────────── Public API ─────────────────────────────

export const presignPut = (key, contentType, expiresIn = 3600) => driver.presignPut(key, contentType, expiresIn);
export const presignGet = (key, expiresIn = 3600) => driver.presignGet(key, expiresIn);

/** Download URL for media: CloudFront when configured (S3 only), otherwise a 24h signed URL. */
export function mediaUrl(key) {
  if (!isLocal && config.cdnBaseUrl) return Promise.resolve(`${config.cdnBaseUrl}/${encodeKey(key)}`);
  return presignGet(key, 24 * 3600);
}

/** Stream the object once to compute SHA-256 and size. Returns null if the object does not exist. */
export const hashObject = (key) => driver.hashObject(key);
export const putObject = (key, body, contentType) => driver.putObject(key, body, contentType);
export const deleteObject = (key) => driver.deleteObject(key);

/** Safe key fragment from an uploaded filename. */
export const safeFilename = (name) =>
  String(name).replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(-100) || 'file';
