import { sha256Hex } from '../lib/crypto.js';
import { isAdLive } from './campaigns.js';
import { maskToDays } from './runRules.js';

const maxDate = (a, b) => (!a ? b ?? null : !b ? a : a > b ? a : b);
const minDate = (a, b) => (!a ? b ?? null : !b ? a : a < b ? a : b);

/**
 * Effective run dates: the ad's own run dates intersected with its campaign's dates.
 * Returns null when the intersection is empty.
 */
export function effectiveDates(ad) {
  const startDate = ad.campaignId ? maxDate(ad.runStartDate, ad.campaignStartDate) : ad.runStartDate ?? null;
  const endDate = ad.campaignId ? minDate(ad.runEndDate, ad.campaignEndDate) : ad.runEndDate ?? null;
  if (startDate && endDate && startDate > endDate) return null;
  return { startDate, endDate };
}

/**
 * Pure manifest builder. `ads` are the ads targeting the device (already filtered by targeting).
 * URLs are excluded from the version hash (they change on every request), so the caller signs URLs
 * only when the device actually needs a new manifest.
 *
 * @param {object} input
 * @param {string} input.timezone
 * @param {Array<object>} input.ads  rows from data/manifest.js (camelCase)
 * @param {object} input.settings
 * @param {string} input.today YYYY-MM-DD in the venue timezone
 * @returns {{version: string, body: object, mediaKeys: Array<{adId:number,key:string}>}}
 */
export function buildManifest({ timezone, ads, settings, today }) {
  const out = [];
  const keys = [];
  for (const ad of [...ads].sort((a, b) => a.id - b.id)) {
    if (!ad.active || !isAdLive(ad, today)) continue;
    const dates = effectiveDates(ad);
    if (!dates || (dates.endDate && dates.endDate < today)) continue;
    out.push({
      adId: ad.id,
      title: ad.title,
      type: ad.type,
      mimeType: ad.mimeType,
      sha256: ad.sha256,
      sizeBytes: ad.sizeBytes,
      durationMs: ad.type === 'image' ? ad.defaultDurationMs : ad.durationMs ?? 0,
      priority: ad.priority,
      playsPerLoop: ad.playsPerLoop,
      days: maskToDays(ad.daysMask),
      startTime: ad.startTime ?? null,
      endTime: ad.endTime ?? null,
      startDate: dates.startDate,
      endDate: dates.endDate,
    });
    keys.push({ adId: ad.id, key: ad.s3Key });
  }

  const body = { timezone: timezone || 'UTC', ads: out, settings };
  return { version: sha256Hex(JSON.stringify(body)), body, mediaKeys: keys };
}

/** Attach signed URLs and generatedAt. `urls` is a Map adId -> url. */
export function finalizeManifest(built, urls, now = new Date()) {
  const { ads, ...rest } = built.body;
  return {
    version: built.version,
    generatedAt: now.toISOString(),
    ...rest,
    ads: ads.map((a) => ({ ...a, url: urls.get(a.adId) ?? null })),
  };
}
