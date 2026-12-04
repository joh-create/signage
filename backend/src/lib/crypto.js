import { createHash, randomBytes } from 'node:crypto';

export const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');

/** URL-safe random token (default 32 bytes = 256 bits). */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
