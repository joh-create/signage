// Team management. Admins create logins (managers/agents), set roles and the venues (locations)
// each person covers. Managers may list users (to assign tickets); only admins create/edit them.
// Client logins (role 'client') belong to one advertiser and are listed with ?advertiserId=.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, conflict, toIso, HttpError } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { requireRole } from '../middleware/auth.js';

const r = Router();
const STAFF_ROLES = ['admin', 'manager', 'agent', 'viewer'];
const ROLES = [...STAFF_ROLES, 'client'];

const USER_SELECT = `SELECT u.*,
  (SELECT GROUP_CONCAT(uv.venue_id ORDER BY uv.venue_id) FROM user_venues uv WHERE uv.user_id = u.id) AS venue_ids
FROM users u`;

const mapUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  advertiserId: u.advertiser_id ?? null,
  isActive: u.is_active == null ? true : !!u.is_active,
  venueIds: u.venue_ids ? String(u.venue_ids).split(',').map(Number) : [],
  lastLoginAt: toIso(u.last_login_at),
  createdAt: toIso(u.created_at),
});

async function setVenues(q, userId, venueIds) {
  await q('DELETE FROM user_venues WHERE user_id = ?', [userId]);
  const ids = [...new Set(venueIds)];
  if (!ids.length) return;
  const found = await q('SELECT id FROM venues WHERE id IN (?)', [ids]);
  if (found.length !== ids.length) throw badRequest('One or more venues not found');
  await q('INSERT INTO user_venues (user_id, venue_id) VALUES ?', [ids.map((id) => [userId, id])]);
}

// List — admins and managers (managers need it to assign tickets). Staff only, unless
// ?advertiserId= asks for that advertiser's client logins.
const listSchema = z.object({ advertiserId: v.qId });

r.get(
  '/',
  requireRole('admin', 'manager'),
  ah(async (req, res) => {
    const { advertiserId } = parse(listSchema, req.query);
    const rows = advertiserId
      ? await query(`${USER_SELECT} WHERE u.role = 'client' AND u.advertiser_id = ? ORDER BY u.name`, [advertiserId])
      : await query(`${USER_SELECT} WHERE u.role <> 'client' ORDER BY u.name`);
    res.json({ items: rows.map(mapUser) });
  }),
);

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(200),
  name: v.name,
  role: z.enum(ROLES),
  venueIds: z.array(v.id).max(1000).optional(),
  /** Required for (and only for) role 'client'. */
  advertiserId: v.optId,
});

r.post(
  '/',
  requireRole('admin'),
  ah(async (req, res) => {
    const b = parse(createSchema, req.body);
    if (await one('SELECT id FROM users WHERE email = ?', [b.email])) throw conflict('A user with this email already exists');
    const isClient = b.role === 'client';
    if (isClient && !b.advertiserId) throw badRequest('A client login needs an advertiser');
    if (isClient && !(await one('SELECT id FROM advertisers WHERE id = ?', [b.advertiserId]))) throw badRequest('Advertiser not found');
    const hash = await bcrypt.hash(b.password, 12);
    const id = await tx(async (q) => {
      const ins = await q('INSERT INTO users (email, password_hash, name, role, advertiser_id) VALUES (?, ?, ?, ?, ?)', [
        b.email,
        hash,
        b.name,
        b.role,
        isClient ? b.advertiserId : null,
      ]);
      if (!isClient) await setVenues(q, ins.insertId, b.venueIds ?? []);
      return ins.insertId;
    });
    res.status(201).json(mapUser(await one(`${USER_SELECT} WHERE u.id = ?`, [id])));
  }),
);

const patchSchema = z.object({
  name: v.name.optional(),
  role: z.enum(STAFF_ROLES).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(200).optional(),
  venueIds: z.array(v.id).max(1000).optional(),
});

r.patch(
  '/:id',
  requireRole('admin'),
  ah(async (req, res) => {
    const id = idParam(req);
    const u = await one('SELECT * FROM users WHERE id = ?', [id]);
    if (!u) throw notFound('User');
    const b = parse(patchSchema, req.body);
    if (b.role && u.role === 'client') throw badRequest("A client login's role can't be changed");

    // Never let the last active admin be demoted or disabled (lockout guard).
    const losingAdmin = u.role === 'admin' && ((b.role && b.role !== 'admin') || b.isActive === false);
    if (losingAdmin) {
      const { n } = await one("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?", [id]);
      if (Number(n) === 0) throw badRequest('Cannot remove the last admin');
    }

    await tx(async (q) => {
      const fields = {};
      if (b.name !== undefined) fields.name = b.name;
      if (b.role !== undefined) fields.role = b.role;
      if (b.isActive !== undefined) fields.is_active = b.isActive ? 1 : 0;
      if (b.password !== undefined) fields.password_hash = await bcrypt.hash(b.password, 12);
      if (Object.keys(fields).length) {
        const set = Object.keys(fields).map((k) => `${k} = ?`).join(', ');
        await q(`UPDATE users SET ${set} WHERE id = ?`, [...Object.values(fields), id]);
      }
      if (b.venueIds !== undefined) await setVenues(q, id, b.venueIds);
    });
    res.json(mapUser(await one(`${USER_SELECT} WHERE u.id = ?`, [id])));
  }),
);

// Soft delete: deactivate (keeps ticket history and assignment references intact).
r.delete(
  '/:id',
  requireRole('admin'),
  ah(async (req, res) => {
    const id = idParam(req);
    if (id === req.user.id) throw new HttpError(400, 'bad_request', 'You cannot deactivate your own account');
    const u = await one('SELECT * FROM users WHERE id = ?', [id]);
    if (!u) throw notFound('User');
    if (u.role === 'admin') {
      const { n } = await one("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?", [id]);
      if (Number(n) === 0) throw badRequest('Cannot remove the last admin');
    }
    await query('UPDATE users SET is_active = 0 WHERE id = ?', [id]);
    res.status(204).end();
  }),
);

export default r;
