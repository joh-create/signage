import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, one } from '../db.js';
import { ah, parse, HttpError } from '../lib/http.js';
import { userAuth, signToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { mapUser } from '../mappers.js';

const r = Router();

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

r.post(
  '/login',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 20 }),
  ah(async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const u = await one('SELECT * FROM users WHERE email = ? AND is_active = 1', [email]);
    if (!u || !(await bcrypt.compare(password, u.password_hash))) {
      // A self-registered advertiser not approved yet: say so (only with the right password).
      const s = u ? null : await one('SELECT status, password_hash FROM client_signups WHERE email = ? ORDER BY id DESC LIMIT 1', [email]);
      if (s && s.status !== 'approved' && (await bcrypt.compare(password, s.password_hash))) {
        throw new HttpError(
          403,
          'not_approved',
          s.status === 'pending'
            ? 'Your registration is waiting for approval. You can sign in once our team approves it.'
            : 'Your registration was not approved. Please contact us for details.',
        );
      }
      throw new HttpError(401, 'unauthorized', 'Invalid email or password');
    }
    await query('UPDATE users SET last_login_at = ? WHERE id = ?', [new Date(), u.id]);
    const user = mapUser(u);
    res.json({ token: signToken(user), user });
  }),
);

r.get(
  '/me',
  userAuth,
  ah(async (req, res) => {
    const u = await one('SELECT * FROM users WHERE id = ? AND is_active = 1', [req.user.id]);
    if (!u) throw new HttpError(401, 'unauthorized', 'User no longer active');
    res.json({ user: mapUser(u) });
  }),
);

export default r;
