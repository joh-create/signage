/** Calendar date 'YYYY-MM-DD' of `date` in the given IANA timezone (falls back to UTC). */
export function dateInTz(date, timeZone) {
  const fmt = (tz) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  try {
    return fmt(timeZone || 'UTC');
  } catch {
    return fmt('UTC');
  }
}

/**
 * Whether an ad may be shipped to screens on `today` (YYYY-MM-DD).
 * Ads without a campaign always qualify. Campaign ads qualify while the campaign is active and not past
 * its end date. Future campaigns qualify too, so screens can pre-cache; the player enforces start/end dates.
 */
export function isAdLive(ad, today) {
  if (ad.status !== 'ready' || !ad.sha256) return false;
  if (!ad.campaignId) return true;
  return ad.campaignStatus === 'active' && (!ad.campaignEndDate || ad.campaignEndDate >= today);
}
