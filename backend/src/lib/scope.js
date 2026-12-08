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

/**
 * Venues a staff user's *screens, ads and reports* are limited to. null = no limit (admins, and staff
 * with no venues assigned: assigning venues in Team is what restricts a login).
 */
export async function screenVenueIds(user) {
  if (!user || user.role === 'admin') return null;
  const ids = await venueIdsFor(user);
  return ids.length ? ids : null;
}

/** SQL for "ad `a` plays on at least one screen in these venues" (params: ids three times). */
export const AD_IN_VENUES_SQL = `(a.target_all = 1 OR EXISTS (
  SELECT 1 FROM ad_targets t
    LEFT JOIN devices dd ON dd.id = t.device_id
    LEFT JOIN devices dg ON dg.group_id = t.group_id
  WHERE t.ad_id = a.id AND (t.venue_id IN (?) OR dd.venue_id IN (?) OR dg.venue_id IN (?))))`;
