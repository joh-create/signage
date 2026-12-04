import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { one } from '../db.js';
import { HttpError, ah } from '../lib/http.js';
import { sha256Hex } from '../lib/crypto.js';

const bearer = (req) => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

export const signToken = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role, email: user.email, name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

/** Admin JWT auth. Viewers are read-only (GET only). */
export function adminAuth(req, _res, next) {
  const token = bearer(req);
  if (!token) return next(new HttpError(401, 'unauthorized', 'Missing bearer token'));
  try {
    const p = jwt.verify(token, config.jwtSecret);
    req.user = { id: Number(p.sub), role: p.role, email: p.email, name: p.name };
  } catch {
    return next(new HttpError(401, 'unauthorized', 'Invalid or expired token'));
  }
  if (req.user.role !== 'admin' && req.method !== 'GET') {
    return next(new HttpError(403, 'forbidden', 'Read-only account'));
  }
  next();
}

/** Device token auth. Sets req.device (raw row). Disabled devices get 403. */
export const deviceAuth = ah(async (req, _res, next) => {
  const token = bearer(req);
  if (!token) throw new HttpError(401, 'unauthorized', 'Missing device token');
  const device = await one(
    `SELECT d.*, v.name AS venue_name FROM devices d LEFT JOIN venues v ON v.id = d.venue_id WHERE d.token_hash = ?`,
    [sha256Hex(token)],
  );
  if (!device) throw new HttpError(401, 'unauthorized', 'Unknown device token');
  if (device.status === 'disabled') throw new HttpError(403, 'forbidden', 'Device is disabled');
  req.device = device;
  next();
});
