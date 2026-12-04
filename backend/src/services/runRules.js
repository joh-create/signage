// ISO weekdays: 1 = Monday ... 7 = Sunday. Stored as a bitmask: bit (day-1).

export function daysToMask(days) {
  let mask = 0;
  for (const d of days) {
    if (!Number.isInteger(d) || d < 1 || d > 7) throw new RangeError(`invalid weekday ${d}`);
    mask |= 1 << (d - 1);
  }
  return mask;
}

export function maskToDays(mask) {
  const days = [];
  for (let d = 1; d <= 7; d++) if (mask & (1 << (d - 1))) days.push(d);
  return days;
}

/** 'HH:MM' -> 'HH:MM:00' for a MySQL TIME column. */
export const timeToDb = (t) => `${t}:00`;

/** MySQL TIME string 'HH:MM:SS' -> 'HH:MM'. */
export const timeFromDb = (t) => (t == null ? null : String(t).slice(0, 5));
