// Company-branded ad reference codes: ELB-<ADVERTISER CODE>-<NNN>, e.g. ELB-ACME-007.
// Each advertiser has a short unique code and its own counter; an ad gets its reference once it is
// ready and has an advertiser, and the reference never changes after that.
import { query, tx } from '../db.js';

export const COMPANY_PREFIX = 'ELB';
export const CODE_RE = /^[A-Z0-9]{2,10}$/;

/** Suggested advertiser code from its name: first word, letters/digits only, at most 6 chars. */
export function baseCode(name) {
  const words = String(name ?? '')
    .normalize('NFKD')
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);
  let code = words[0] ?? '';
  for (let i = 1; code.length < 3 && i < words.length; i++) code += words[i];
  code = code.slice(0, 6);
  return code.length >= 2 ? code : 'ADV';
}

/** First of base, base2, base3, ... not in `taken` (a Set of codes). */
export function uniqueCode(base, taken) {
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) {
    const c = `${base.slice(0, 10 - String(i).length)}${i}`;
    if (!taken.has(c)) return c;
  }
}

export const formatRef = (code, seq) => `${COMPANY_PREFIX}-${code}-${String(seq).padStart(3, '0')}`;

/** A free advertiser code for `name` (or the requested one, if free). */
export async function pickAdvertiserCode(name, excludeId = 0) {
  const rows = await query('SELECT code FROM advertisers WHERE code IS NOT NULL AND id <> ?', [excludeId]);
  return uniqueCode(baseCode(name), new Set(rows.map((r) => r.code)));
}

/**
 * Give an ad its reference if it is ready, has an advertiser and has none yet. Call inside a
 * transaction (q): bumping the advertiser's counter locks its row until commit, so numbers never repeat.
 */
export async function assignAdRef(q, adId) {
  const [ad] = await q('SELECT ref_code, advertiser_id, status FROM ads WHERE id = ?', [adId]);
  if (!ad || ad.ref_code || !ad.advertiser_id || ad.status === 'uploading') return ad?.ref_code ?? null;
  const [coded] = await q('SELECT code FROM advertisers WHERE id = ? AND code IS NOT NULL', [ad.advertiser_id]);
  if (!coded) return null; // the startup backfill gives it a code, then numbers the ad
  await q('UPDATE advertisers SET ad_seq = ad_seq + 1 WHERE id = ?', [ad.advertiser_id]);
  const [adv] = await q('SELECT code, ad_seq FROM advertisers WHERE id = ?', [ad.advertiser_id]);
  const ref = formatRef(adv.code, adv.ad_seq);
  await q('UPDATE ads SET ref_code = ? WHERE id = ? AND ref_code IS NULL', [ref, adId]);
  return ref;
}

/** Startup backfill: codes for advertisers without one, then references for ads without one (oldest first). */
export async function backfillAdRefs() {
  const advs = await query('SELECT id, name FROM advertisers WHERE code IS NULL ORDER BY id');
  for (const a of advs) {
    await query('UPDATE advertisers SET code = ? WHERE id = ? AND code IS NULL', [await pickAdvertiserCode(a.name, a.id), a.id]);
  }
  const ads = await query(
    "SELECT id FROM ads WHERE ref_code IS NULL AND advertiser_id IS NOT NULL AND status <> 'uploading' ORDER BY created_at, id",
  );
  for (const a of ads) await tx((q) => assignAdRef(q, a.id));
  if (advs.length || ads.length) console.log(`[refs] coded ${advs.length} advertisers, numbered ${ads.length} ads`);
}
