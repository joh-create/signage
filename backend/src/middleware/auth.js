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

/** Verify the bearer JWT and set req.user; returns an HttpError instead of throwing. */
function verifyUser(req) {
  const token = bearer(req);
  if (!token) return new HttpError(401, 'unauthorized', 'Missing bearer token');
  try {
    const p = jwt.verify(token, config.jwtSecret);
    req.user = { id: Number(p.sub), role: p.role, email: p.email, name: p.name };
    return null;
  } catch {
    return new HttpError(401, 'unauthorized', 'Invalid or expired token');
  }
}

const clientBlocked = () => new HttpError(403, 'forbidden', 'Client accounts can only use the client portal');

/** Staff JWT auth for the admin API. Viewers/managers/agents are read-only (GET only); clients are refused. */
export function adminAuth(req, _res, next) {
  const err = verifyUser(req);
  if (err) return next(err);
  if (req.user.role === 'client') return next(clientBlocked());
  if (req.user.role !== 'admin' && req.method !== 'GET') {
    return next(new HttpError(403, 'forbidden', 'Read-only account'));
  }
  next();
}

/**
 * Staff JWT auth with no method restriction: sets req.user for any staff role. Per-route role checks
 * (see requireRole / lib/scope.js) decide what each role may do. Used by /submissions and /users,
 * where managers and agents need to write within their scope. Clients are refused.
 */
export function authAny(req, _res, next) {
  const err = verifyUser(req);
  if (err) return next(err);
  if (req.user.role === 'client') return next(clientBlocked());
  next();
}

/** Any signed-in user, staff or client (e.g. GET /auth/me). */
export function userAuth(req, _res, next) {
  next(verifyUser(req) ?? undefined);
}

/**
 * Client portal auth: only 'client' users, still active and linked to an advertiser. Sets
 * req.client = { advertiserId }; every /client route is scoped to that advertiser.
 */
export const clientAuth = ah(async (req, _res, next) => {
  const err = verifyUser(req);
  if (err) throw err;
  if (req.user.role !== 'client') throw new HttpError(403, 'forbidden', 'Client portal only');
  const u = await one("SELECT advertiser_id FROM users WHERE id = ? AND is_active = 1 AND role = 'client'", [req.user.id]);
  if (!u?.advertiser_id) throw new HttpError(401, 'unauthorized', 'Account is no longer active');
  req.client = { advertiserId: Number(u.advertiser_id) };
  next();
});

/** Guard a route to the given roles. */
export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'forbidden', 'Not allowed for your role'));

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
