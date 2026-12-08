// Advertiser self-registration. Anyone can register from the public site (POST /public/register);
// the request waits as 'pending' until staff approve it, which creates or links the advertiser and
// activates the client login with the password they chose. Nothing is accessible before approval.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, conflict, toIso } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { pickAdvertiserCode } from '../services/adRefs.js';
import { sendAlert } from '../alerts.js';

const mapSignup = (s) => ({
  id: s.id,
  companyName: s.company_name,
  contactName: s.contact_name,
  email: s.email,
  phone: s.phone,
  city: s.city,
  businessType: s.business_type,
  message: s.message,
  status: s.status,
  reviewNote: s.review_note,
  advertiserId: s.advertiser_id,
  advertiserName: s.advertiser_name ?? null,
  reviewedAt: toIso(s.reviewed_at),
  createdAt: toIso(s.created_at),
});

const SELECT = `SELECT s.*, adv.name AS advertiser_name FROM client_signups s
  LEFT JOIN advertisers adv ON adv.id = s.advertiser_id`;

// ---- public: register ----
export const publicSignupRouter = Router();

const optional = (max) => z.string().trim().max(max).optional().transform((s) => s || null);

const registerSchema = z.object({
  companyName: z.string().trim().min(2, 'Enter your business name').max(255),
  contactName: z.string().trim().min(2, 'Enter your name').max(255),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(255),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Enter a valid phone number'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  city: optional(120),
  businessType: optional(255),
  message: optional(1000),
  /** Honeypot: real people leave it empty. */
  website: z.string().max(500).optional(),
});

publicSignupRouter.post(
  '/register',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }),
  ah(async (req, res) => {
    const b = parse(registerSchema, req.body);
    // Honeypot filled (bot, or a browser autofilled it): pretend success, store nothing.
    if (b.website) return res.status(201).json({ ok: true });
    if (await one('SELECT id FROM users WHERE email = ?', [b.email])) {
      throw conflict('An account with this email already exists. Please sign in instead.');
    }
    if (await one("SELECT id FROM client_signups WHERE email = ? AND status = 'pending'", [b.email])) {
      throw conflict('We already have your registration and will review it soon.');
    }
    const hash = await bcrypt.hash(b.password, 12);
    await query(
      `INSERT INTO client_signups (company_name, contact_name, email, phone, city, business_type, message, password_hash, source_ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.companyName, b.contactName, b.email, b.phone, b.city, b.businessType, b.message, hash, req.ip ?? null],
    );
    void sendAlert(
      `New advertiser registration: ${b.companyName}`,
      `${b.contactName} (${b.companyName}) registered as an advertiser. Phone ${b.phone}, ${b.email}. Review it under Approvals → New clients.`,
    );
    res.status(201).json({ ok: true });
  }),
);

// ---- staff: review ----
const r = Router();

const listSchema = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() });

r.get(
  '/',
  ah(async (req, res) => {
    const { status } = parse(listSchema, req.query);
    const rows = await query(`${SELECT} WHERE s.status = ? ORDER BY s.created_at DESC LIMIT 500`, [status ?? 'pending']);
    res.json({ items: rows.map(mapSignup) });
  }),
);

async function getSignup(id) {
  const s = await one(`${SELECT} WHERE s.id = ?`, [id]);
  if (!s) throw notFound('Registration');
  return s;
}

/** Approve: link to an existing advertiser (advertiserId) or create one from the registration. */
const approveSchema = z.object({ advertiserId: v.optId });

r.post(
  '/:id/approve',
  ah(async (req, res) => {
    const id = idParam(req);
    const s = await getSignup(id);
    if (s.status !== 'pending') throw conflict(`This registration is already ${s.status}`);
    const b = parse(approveSchema, req.body);
    if (b.advertiserId && !(await one('SELECT id FROM advertisers WHERE id = ?', [b.advertiserId]))) {
      throw badRequest('Advertiser not found');
    }
    if (await one('SELECT id FROM users WHERE email = ?', [s.email])) {
      throw conflict('A login with this email already exists');
    }
    const code = b.advertiserId ? null : await pickAdvertiserCode(s.company_name);
    await tx(async (q) => {
      let advertiserId = b.advertiserId;
      if (!advertiserId) {
        const notes = [s.city && `City: ${s.city}`, s.business_type && `Business: ${s.business_type}`, s.message]
          .filter(Boolean)
          .join('\n');
        const ins = await q(
          'INSERT INTO advertisers (name, code, contact_name, email, phone, notes) VALUES (?, ?, ?, ?, ?, ?)',
          [s.company_name, code, s.contact_name, s.email, s.phone, notes || null],
        );
        advertiserId = ins.insertId;
      }
      const user = await q(
        "INSERT INTO users (email, password_hash, name, role, advertiser_id) VALUES (?, ?, ?, 'client', ?)",
        [s.email, s.password_hash, s.contact_name, advertiserId],
      );
      await q(
        "UPDATE client_signups SET status = 'approved', advertiser_id = ?, user_id = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
        [advertiserId, user.insertId, req.user.id, new Date(), id],
      );
    });
    res.json(mapSignup(await getSignup(id)));
  }),
);

const rejectSchema = z.object({ reason: z.string().trim().max(1000).optional() });

r.post(
  '/:id/reject',
  ah(async (req, res) => {
    const id = idParam(req);
    const s = await getSignup(id);
    if (s.status !== 'pending') throw conflict(`This registration is already ${s.status}`);
    const { reason } = parse(rejectSchema, req.body);
    await query(
      "UPDATE client_signups SET status = 'rejected', review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
      [reason || null, req.user.id, new Date(), id],
    );
    res.json(mapSignup(await getSignup(id)));
  }),
);

export default r;
