// Idempotent seed: admin user + demo venue/group/advertiser/campaign. Usage: npm run seed
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { pool, query, one } from '../src/db.js';

const email = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME || 'Admin';

if (!password) {
  console.error('[seed] ADMIN_PASSWORD is required');
  process.exit(1);
}
if (config.env === 'production' && password.length < 12) {
  console.error('[seed] ADMIN_PASSWORD must be at least 12 characters in production');
  process.exit(1);
}

async function ensure(table, where, insert) {
  const keys = Object.keys(where);
  const row = await one(`SELECT id FROM ${table} WHERE ${keys.map((k) => `${k} = ?`).join(' AND ')}`, Object.values(where));
  if (row) return row.id;
  const data = { ...where, ...insert };
  const cols = Object.keys(data);
  const res = await query(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(data));
  return res.insertId;
}

const iso = (d) => d.toISOString().slice(0, 10);

try {
  const existing = await one('SELECT id FROM users WHERE email = ?', [email]);
  if (!existing) {
    await query('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)', [
      email,
      await bcrypt.hash(password, 12),
      name,
      'admin',
    ]);
    console.log(`[seed] created admin ${email}`);
  }

  // Demo data only on an empty database.
  const { n } = await one('SELECT COUNT(*) AS n FROM venues');
  if (Number(n) === 0) {
    await ensure('venues', { name: 'Demo Gym' }, { city: 'Demo City', timezone: process.env.SEED_TIMEZONE || 'UTC' });
    await ensure('device_groups', { name: 'Gyms' }, {});
    const advertiserId = await ensure('advertisers', { name: 'Demo Advertiser' }, { contact_name: 'Jane Doe' });
    const start = new Date();
    const end = new Date(Date.now() + 90 * 24 * 3600 * 1000);
    await ensure('campaigns', { name: 'Launch Campaign', advertiser_id: advertiserId }, {
      start_date: iso(start),
      end_date: iso(end),
      status: 'active',
    });
    console.log('[seed] demo venue, group, advertiser, and campaign created');
  }
  console.log('[seed] done');
} finally {
  await pool.end();
}
