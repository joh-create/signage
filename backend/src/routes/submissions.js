// Admin/team ticketing for self-serve leads. Visibility and actions are scoped by role:
// admin = everything, manager = their venues, agent = their venues or tickets assigned to them.
import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx, updateById } from '../db.js';
import { ah, parse, idParam, notFound, badRequest, conflict, HttpError } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { SUBMISSION_SELECT, mapSubmission, mapSubmissionEvent, logEvent } from '../data/submissions.js';
import { deleteObject } from '../storage.js';
import { venueIdsFor, canManageSubmission } from '../lib/scope.js';

const r = Router();

const ACTIVE = ['new', 'assigned', 'approved']; // the open pipeline (excludes rejected/played/expired)

/** WHERE clause + params that limit rows to what `user` may see. */
async function scopeWhere(user) {
  const ids = await venueIdsFor(user);
  if (ids === null) return { sql: "s.status <> 'uploading'", params: [] };
  if (user.role === 'agent') {
    return {
      sql: "s.status <> 'uploading' AND (s.assigned_to = ? OR (s.venue_id IS NOT NULL AND s.venue_id IN (?)))",
      params: [user.id, ids.length ? ids : [-1]],
    };
  }
  // manager
  return { sql: "s.status <> 'uploading' AND s.venue_id IN (?)", params: [ids.length ? ids : [-1]] };
}

const listSchema = z.object({
  status: z.enum(['new', 'assigned', 'approved', 'rejected', 'played', 'expired', 'open']).optional(),
  deviceId: v.qId,
  assignedTo: v.qId,
  q: z.string().trim().max(100).optional(),
});

r.get(
  '/',
  ah(async (req, res) => {
    const f = parse(listSchema, req.query);
    const scope = await scopeWhere(req.user);
    const where = [scope.sql];
    const vals = [...scope.params];
    const add = (sql, ...p) => {
      where.push(sql);
      vals.push(...p);
    };
    if (f.status === 'open') add('s.status IN (?)', ACTIVE);
    else if (f.status) add('s.status = ?', f.status);
    if (f.deviceId) add('s.device_id = ?', f.deviceId);
    if (f.assignedTo) add('s.assigned_to = ?', f.assignedTo);
    if (f.q) add('(s.contact_name LIKE ? OR s.company_name LIKE ? OR s.phone LIKE ?)', `%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
    const rows = await query(`${SUBMISSION_SELECT} WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT 1000`, vals);
    res.json({ items: await Promise.all(rows.map(mapSubmission)) });
  }),
);

/** Load a submission the user is allowed to see, or throw 404/403. */
async function visibleSubmission(req) {
  const id = idParam(req);
  const row = await one(`${SUBMISSION_SELECT} WHERE s.id = ?`, [id]);
  if (!row || row.status === 'uploading') throw notFound('Submission');
  const ids = await venueIdsFor(req.user);
  if (ids !== null) {
    const inVenue = row.venue_id != null && ids.includes(Number(row.venue_id));
    const mine = row.assigned_to === req.user.id;
    if (!(inVenue || mine)) throw notFound('Submission');
  }
  return { id, row, venueIds: ids };
}

r.get(
  '/:id',
  ah(async (req, res) => {
    const { id, row } = await visibleSubmission(req);
    const events = await query(
      `SELECT e.*, u.name AS user_name FROM submission_events e
       LEFT JOIN users u ON u.id = e.user_id WHERE e.submission_id = ? ORDER BY e.created_at ASC`,
      [id],
    );
    res.json({ ...(await mapSubmission(row)), events: events.map(mapSubmissionEvent) });
  }),
);

const assertCanManage = (req, row, venueIds) => {
  if (!canManageSubmission(req.user, row, venueIds)) throw new HttpError(403, 'forbidden', 'Not allowed for your role');
};

const patchSchema = z.object({
  assignedTo: v.id.nullable().optional(),
  note: z.string().trim().min(1).max(1000).optional(),
});

r.patch(
  '/:id',
  ah(async (req, res) => {
    const { id, row, venueIds } = await visibleSubmission(req);
    assertCanManage(req, row, venueIds);
    const b = parse(patchSchema, req.body);

    if (b.assignedTo !== undefined) {
      if (b.assignedTo !== null) {
        const u = await one("SELECT id, name FROM users WHERE id = ? AND is_active = 1 AND role IN ('admin','manager','agent')", [b.assignedTo]);
        if (!u) throw badRequest('Assignee not found');
      }
      const nextStatus = b.assignedTo && row.status === 'new' ? 'assigned' : row.status;
      await query('UPDATE submissions SET assigned_to = ?, status = ? WHERE id = ?', [b.assignedTo, nextStatus, id]);
      await logEvent(id, req.user.id, 'assigned', b.assignedTo ? `Assigned to user #${b.assignedTo}` : 'Unassigned');
    }
    if (b.note) await logEvent(id, req.user.id, 'note', b.note);

    const fresh = await one(`${SUBMISSION_SELECT} WHERE s.id = ?`, [id]);
    res.json(await mapSubmission(fresh));
  }),
);

// Approve → create a one-shot trial ad that plays once on the exact screen the QR was scanned on.
r.post(
  '/:id/approve',
  ah(async (req, res) => {
    const { id, row, venueIds } = await visibleSubmission(req);
    assertCanManage(req, row, venueIds);
    if (row.status === 'approved') return res.json(await mapSubmission(row));
    if (!['new', 'assigned'].includes(row.status)) throw conflict(`Cannot approve a ${row.status} submission`);
    if (!row.s3_key || !row.sha256) throw badRequest('Submission has no uploaded creative');

    const title = `${row.company_name || row.contact_name} (trial)`.slice(0, 255);
    const adId = await tx(async (q) => {
      const ins = await q(
        `INSERT INTO ads (title, type, mime_type, size_bytes, sha256, s3_key, duration_ms, default_duration_ms,
           status, active, priority, plays_per_loop, days_mask, target_all, one_shot, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 10000, 'ready', 1, 8, 1, 127, 0, 1, ?)`,
        [
          title,
          row.creative_type,
          row.mime_type,
          row.size_bytes ?? 0,
          row.sha256,
          row.s3_key,
          row.creative_type === 'video' ? row.duration_ms ?? null : null,
          req.user.id,
        ],
      );
      const newAdId = ins.insertId;
      await q('INSERT INTO ad_targets (ad_id, group_id, device_id) VALUES (?, ?, ?)', [newAdId, null, row.device_id]);
      await updateById('submissions', id, { status: 'approved', ad_id: newAdId, approved_at: new Date() }, q);
      await logEvent(id, req.user.id, 'approved', `Plays once on ${row.device_name ?? `screen #${row.device_id}`}`, q);
      return newAdId;
    });

    const fresh = await one(`${SUBMISSION_SELECT} WHERE s.id = ?`, [id]);
    res.json({ ...(await mapSubmission(fresh)), adId });
  }),
);

const rejectSchema = z.object({ reason: z.string().trim().max(1000).optional() });

r.post(
  '/:id/reject',
  ah(async (req, res) => {
    const { id, row, venueIds } = await visibleSubmission(req);
    assertCanManage(req, row, venueIds);
    if (['rejected', 'played'].includes(row.status)) throw conflict(`Already ${row.status}`);
    const b = parse(rejectSchema, req.body);

    await tx(async (q) => {
      if (row.ad_id) await q("UPDATE ads SET status = 'archived', active = 0 WHERE id = ?", [row.ad_id]);
      // Clear the stored key too, so the lead no longer reports a creative URL to a now-deleted object.
      await updateById('submissions', id, { status: 'rejected', s3_key: null }, q);
      await logEvent(id, req.user.id, 'rejected', b.reason || null, q);
    });
    // Free the storage the trial creative used (leads are kept; the file is not needed once rejected).
    if (row.s3_key) await deleteObject(row.s3_key).catch(() => {});

    const fresh = await one(`${SUBMISSION_SELECT} WHERE s.id = ?`, [id]);
    res.json(await mapSubmission(fresh));
  }),
);

export default r;
