import { Router } from 'express';
import { z } from 'zod';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound, conflict } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { mapAdvertiser } from '../mappers.js';
import { CODE_RE, pickAdvertiserCode } from '../services/adRefs.js';

const r = Router();

const SELECT = `SELECT adv.*, (SELECT COUNT(*) FROM ads a WHERE a.advertiser_id = adv.id AND a.status <> 'archived') AS ad_count
FROM advertisers adv`;

const schema = z.object({
  name: v.name,
  contactName: v.optText(255),
  email: z.string().trim().email().max(255).nullable().optional().or(z.literal('').transform(() => null)),
  phone: v.optText(64),
  notes: v.optText(5000),
  /** Short code used in ad references (ELB-<CODE>-007). Auto-generated from the name when omitted. */
  code: z.string().trim().toUpperCase().regex(CODE_RE, 'Code must be 2–10 letters or digits').optional(),
});

/** Reject a code another advertiser already uses. */
async function assertCodeFree(code, id = 0) {
  if (await one('SELECT id FROM advertisers WHERE code = ? AND id <> ?', [code, id])) {
    throw conflict(`Code ${code} is already used by another advertiser`);
  }
}

const get = async (id) => {
  const row = await one(`${SELECT} WHERE adv.id = ?`, [id]);
  if (!row) throw notFound('Advertiser');
  return mapAdvertiser(row);
};

const toRow = (b) => ({ name: b.name, contact_name: b.contactName, email: b.email, phone: b.phone, notes: b.notes });

r.get('/', ah(async (_req, res) => res.json({ items: (await query(`${SELECT} ORDER BY adv.name`)).map(mapAdvertiser) })));

r.get('/:id', ah(async (req, res) => res.json(await get(idParam(req)))));

r.post(
  '/',
  ah(async (req, res) => {
    const b = parse(schema, req.body);
    const row = toRow(b);
    if (b.code) await assertCodeFree(b.code);
    const code = b.code ?? (await pickAdvertiserCode(b.name));
    const ins = await query('INSERT INTO advertisers (name, code, contact_name, email, phone, notes) VALUES (?, ?, ?, ?, ?, ?)', [
      row.name,
      code,
      row.contact_name ?? null,
      row.email ?? null,
      row.phone ?? null,
      row.notes ?? null,
    ]);
    res.status(201).json(await get(ins.insertId));
  }),
);

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const cur = await get(id);
    const b = parse(schema.partial(), req.body);
    if (b.code && b.code !== cur.code) {
      if (cur.codeLocked) throw conflict('The code is locked: ads have already been numbered with it');
      await assertCodeFree(b.code, id);
    }
    await updateById('advertisers', id, { ...toRow(b), code: b.code });
    res.json(await get(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const del = await query('DELETE FROM advertisers WHERE id = ?', [idParam(req)]); // FK -> 409 if used
    if (!del.affectedRows) throw notFound('Advertiser');
    res.status(204).end();
  }),
);

export default r;
