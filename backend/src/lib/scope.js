import { query } from '../db.js';

/**
 * Venue (location) scoping for managers and agents.
 * - admin  → null  (sees everything)
 * - others → array of venue ids they cover (empty array = nothing)
 */
export async function venueIdsFor(user) {
  if (user.role === 'admin') return null;
  const rows = await query('SELECT venue_id FROM user_venues WHERE user_id = ?', [user.id]);
  return rows.map((r) => Number(r.venue_id));
}

/** Can this user act on (approve/assign/edit) a submission row they can see? */
export function canManageSubmission(user, sub, venueIds) {
  if (user.role === 'admin' || user.role === 'manager') return true;
  if (user.role === 'agent') {
    return sub.assigned_to === user.id || (sub.venue_id != null && venueIds?.includes(Number(sub.venue_id)));
  }
  return false; // viewer: read-only
}
