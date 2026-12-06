import { query } from '../db.js';
import { toIso } from '../lib/http.js';
import { presignGet } from '../storage.js';

export const SUBMISSION_SELECT = `SELECT s.*, d.name AS device_name, v.name AS venue_name,
  u.name AS assigned_name, u.email AS assigned_email
FROM submissions s
  LEFT JOIN devices d ON d.id = s.device_id
  LEFT JOIN venues v ON v.id = s.venue_id
  LEFT JOIN users u ON u.id = s.assigned_to`;

const n = (x) => (x == null ? null : Number(x));

/** Row → API shape. Includes a short-lived signed URL for the creative when one is stored. */
export const mapSubmission = async (r) => ({
  id: r.id,
  deviceId: r.device_id,
  deviceName: r.device_name ?? null,
  venueId: r.venue_id,
  venueName: r.venue_name ?? null,
  contactName: r.contact_name,
  phone: r.phone,
  email: r.email ?? null,
  companyName: r.company_name ?? null,
  businessType: r.business_type ?? null,
  creativeType: r.creative_type ?? null,
  mimeType: r.mime_type ?? null,
  sizeBytes: n(r.size_bytes),
  durationMs: n(r.duration_ms),
  status: r.status,
  assignedTo: r.assigned_to,
  assignedName: r.assigned_name ?? null,
  adId: r.ad_id,
  note: r.note ?? null,
  creativeUrl: r.s3_key && r.status !== 'uploading' ? await presignGet(r.s3_key, 3600) : null,
  createdAt: toIso(r.created_at),
  updatedAt: toIso(r.updated_at),
  approvedAt: toIso(r.approved_at),
  playedAt: toIso(r.played_at),
});

export const mapSubmissionEvent = (r) => ({
  id: Number(r.id),
  type: r.type,
  detail: r.detail ?? null,
  userId: r.user_id,
  userName: r.user_name ?? null,
  createdAt: toIso(r.created_at),
});

/** Append a ticket activity-log entry (best-effort; never blocks the main action). */
export async function logEvent(submissionId, userId, type, detail = null, q = query) {
  await q('INSERT INTO submission_events (submission_id, user_id, type, detail) VALUES (?, ?, ?, ?)', [
    submissionId,
    userId ?? null,
    type,
    detail,
  ]);
}
