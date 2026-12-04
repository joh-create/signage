import { Router } from 'express';
import { z } from 'zod';
import { query, one, updateById } from '../db.js';
import { ah, parse, idParam, notFound } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { mapGroup } from '../mappers.js';

const r = Router();

const SELECT = `SELECT g.*, (SELECT COUNT(*) FROM devices d WHERE d.group_id = g.id) AS device_count
FROM device_groups g`;

const schema = z.object({ name: v.name });

const get = async (id) => {
  const row = await one(`${SELECT} WHERE g.id = ?`, [id]);
  if (!row) throw notFound('Group');
  return mapGroup(row);
};

r.get('/', ah(async (_req, res) => res.json({ items: (await query(`${SELECT} ORDER BY g.name`)).map(mapGroup) })));

r.get('/:id', ah(async (req, res) => res.json(await get(idParam(req)))));

r.post(
  '/',
  ah(async (req, res) => {
    const b = parse(schema, req.body);
    const ins = await query('INSERT INTO device_groups (name) VALUES (?)', [b.name]);
    res.status(201).json(await get(ins.insertId));
  }),
);

r.patch(
  '/:id',
  ah(async (req, res) => {
    const id = idParam(req);
    await get(id);
    const b = parse(schema.partial(), req.body);
    await updateById('device_groups', id, { name: b.name });
    res.json(await get(id));
  }),
);

r.delete(
  '/:id',
  ah(async (req, res) => {
    const del = await query('DELETE FROM device_groups WHERE id = ?', [idParam(req)]);
    if (!del.affectedRows) throw notFound('Group');
    res.status(204).end();
  }),
);

export default r;
