import { Router } from 'express';
import { z } from 'zod';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { mapAdvertiser } from '../mappers.js';

const r = Router();

const SELECT = `SELECT adv.*, (SELECT COUNT(*) FROM ads a WHERE a.advertiser_id = adv.id AND a.status <> 'archived') AS ad_count
FROM advertisers adv`;

const schema = z.object({
  name: v.name,
  contactName: v.optText(255),
  email: z.string().trim().email().max(255).nullable().optional().or(z.literal('').transform(() => null)),
  phone: v.optText(64),
  notes: v.optText(5000),
});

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
    const ins = await query('INSERT INTO advertisers (name, contact_name, email, phone, notes) VALUES (?, ?, ?, ?, ?)', [
      row.name,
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
    await get(id);
    await updateById('advertisers', id, toRow(parse(schema.partial(), req.body)));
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
