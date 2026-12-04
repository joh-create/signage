import { Router } from 'express';
import { z } from 'zod';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound, badRequest } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { mapCampaign } from '../mappers.js';

const r = Router();

const SELECT = `SELECT c.*, adv.name AS advertiser_name,
  (SELECT COUNT(*) FROM ads a WHERE a.campaign_id = c.id AND a.status <> 'archived') AS ad_count
FROM campaigns c JOIN advertisers adv ON adv.id = c.advertiser_id`;

const schema = z.object({
  advertiserId: v.id,
  name: v.name,
  startDate: v.dateStr,
  endDate: v.dateStr,
  status: z.enum(['active', 'paused', 'ended']).optional(),
  notes: v.optText(5000),
});

const get = async (id) => {
  const row = await one(`${SELECT} WHERE c.id = ?`, [id]);
  if (!row) throw notFound('Campaign');
  return mapCampaign(row);
};

const checkDates = (s, e) => {
  if (s > e) throw badRequest('startDate must be on or before endDate');
};

r.get(
  '/',
  ah(async (req, res) => {
    const { advertiserId } = parse(z.object({ advertiserId: v.qId }), req.query);
    const rows = advertiserId
      ? await query(`${SELECT} WHERE c.advertiser_id = ? ORDER BY c.start_date DESC`, [advertiserId])
      : await query(`${SELECT} ORDER BY c.start_date DESC`);
    res.json({ items: rows.map(mapCampaign) });
  }),
);

r.get('/:id', ah(async (req, res) => res.json(await get(idParam(req)))));

r.post(
  '/',
  ah(async (req, res) => {
    const b = parse(schema, req.body);
    checkDates(b.startDate, b.endDate);
    const ins = await query(
      'INSERT INTO campaigns (advertiser_id, name, start_date, end_date, status, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [b.advertiserId, b.name, b.startDate, b.endDate, b.status ?? 'active', b.notes ?? null],
    );
    res.status(201).json(await get(ins.insertId));
  }),
);

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    const cur = await get(id);
    const b = parse(schema.partial(), req.body);
    checkDates(b.startDate ?? cur.startDate, b.endDate ?? cur.endDate);
    await updateById('campaigns', id, {
      advertiser_id: b.advertiserId,
      name: b.name,
      start_date: b.startDate,
      end_date: b.endDate,
      status: b.status,
      notes: b.notes,
    });
    if (b.advertiserId && b.advertiserId !== cur.advertiserId) {
      await query('UPDATE ads SET advertiser_id = ? WHERE campaign_id = ?', [b.advertiserId, id]);
    }
    res.json(await get(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const del = await query('DELETE FROM campaigns WHERE id = ?', [idParam(req)]); // FK -> 409 if ads attached
    if (!del.affectedRows) throw notFound('Campaign');
    res.status(204).end();
  }),
);

export default r;
