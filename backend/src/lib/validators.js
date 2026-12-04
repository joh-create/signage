import { z } from 'zod';

export const isValidTimezone = (tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const id = z.number().int().positive();
export const optId = id.nullable().optional();
/** Query-string id (?venueId=3) */
export const qId = z.coerce.number().int().positive().optional();

export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'invalid date');

export const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'expected HH:MM');

export const timezone = z.string().min(1).max(64).refine(isValidTimezone, 'invalid IANA timezone');

export const name = z.string().trim().min(1).max(255);
export const optText = (max) => z.string().trim().max(max).nullable().optional();
