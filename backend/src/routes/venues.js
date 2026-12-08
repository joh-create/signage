import { Router } from 'express';
import { z } from 'zod';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { mapVenue } from '../mappers.js';
import { screenVenueIds } from '../lib/scope.js';

const r = Router();

const SELECT = `SELECT ve.*, (SELECT COUNT(*) FROM devices d WHERE d.venue_id = ve.id) AS device_count FROM venues ve`;

const schema = z.object({
  name: v.name,
  address: v.optText(500),
  city: v.optText(255),
  timezone: v.timezone,
});

const get = async (id) => {
  const row = await one(`${SELECT} WHERE ve.id = ?`, [id]);
  if (!row) throw notFound('Venue');
  return mapVenue(row);
};

r.get(
  '/',
  ah(async (req, res) => {
    const scope = await screenVenueIds(req.user);
    const rows = scope ? await query(`${SELECT} WHERE ve.id IN (?) ORDER BY ve.name`, [scope]) : await query(`${SELECT} ORDER BY ve.name`);
    res.json({ items: rows.map(mapVenue) });
  }),
);

r.get('/:id', ah(async (req, res) => res.json(await get(idParam(req)))));

r.post(
  '/',
  ah(async (req, res) => {
    const b = parse(schema, req.body);
    const ins = await query('INSERT INTO venues (name, address, city, timezone) VALUES (?, ?, ?, ?)', [
      b.name,
      b.address ?? null,
      b.city ?? null,
      b.timezone,
    ]);
    res.status(201).json(await get(ins.insertId));
  }),
);

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    await get(id);
    const b = parse(schema.partial(), req.body);
    await updateById('venues', id, { name: b.name, address: b.address, city: b.city, timezone: b.timezone });
    res.json(await get(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const del = await query('DELETE FROM venues WHERE id = ?', [idParam(req)]); // FK -> 409 when devices attached
    if (!del.affectedRows) throw notFound('Venue');
    res.status(204).end();
  }),
);

export default r;
