// Ad rotation: which ads are active right now, and in what order one loop plays them.
// Pure ES module, no dependencies. Shared by the web player, scripts/fake-device.js and backend tests.
// The Android player has a line-by-line Kotlin port (com.signage.player.schedule.Rotation).
// Spec: docs/architecture.md "Ad rotation".

const WEEKDAY = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/**
 * Wall-clock parts of `date` in an IANA timezone (falls back to UTC on an unknown zone).
 * @returns {{date: string, day: number, minutes: number}} date 'YYYY-MM-DD', day 1=Mon..7=Sun, minutes since midnight
 */
export function nowParts(date = new Date(), timeZone = 'UTC') {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
  } catch {
    return nowParts(date, 'UTC');
  }
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const hour = Number(get('hour')) % 24;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    day: WEEKDAY[get('weekday')],
    minutes: hour * 60 + Number(get('minute')),
  };
}

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};
const prevDay = (day) => (day === 1 ? 7 : day - 1);

/** Whether an ad's run rules allow it to play at `now` (from nowParts). */
export function isActive(ad, now) {
  if (ad.startDate && now.date < ad.startDate) return false;
  if (ad.endDate && now.date > ad.endDate) return false;
  const days = ad.days && ad.days.length ? ad.days : [1, 2, 3, 4, 5, 6, 7];
  const onDay = (d) => days.includes(d);

  if (ad.startTime == null || ad.endTime == null) return onDay(now.day);
  const start = toMinutes(ad.startTime);
  const end = toMinutes(ad.endTime);
  const t = now.minutes;
  if (start === end) return onDay(now.day);
  if (start < end) return onDay(now.day) && t >= start && t < end;
  // Window crosses midnight: the part after midnight belongs to the previous day's window.
  return (onDay(now.day) && t >= start) || (onDay(prevDay(now.day)) && t < end);
}

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/**
 * One loop, built with smooth weighted round-robin (as in nginx):
 * - each ad appears exactly playsPerLoop times (its weight), spread evenly;
 * - ties go to higher priority, then lower adId, so higher priority plays first within a round;
 * - the ad that just played is skipped when another ad with plays left exists (no back-to-back).
 * Then, best effort, avoid last == first since the loop repeats.
 * @param {Array<{adId:number, priority?:number, playsPerLoop?:number}>} ads already-filtered active ads
 * @returns the ads in play order (same objects, repeated)
 */
export function buildLoop(ads) {
  const items = ads.map((ad) => {
    const weight = clampInt(ad.playsPerLoop, 1, 10, 1);
    return { ad, weight, left: weight, priority: clampInt(ad.priority, 1, 10, 5), current: 0 };
  });
  const total = items.reduce((s, it) => s + it.weight, 0);
  const better = (a, b) =>
    a.current !== b.current ? a.current > b.current : a.priority !== b.priority ? a.priority > b.priority : a.ad.adId < b.ad.adId;

  const seq = [];
  let prev = null;
  for (let step = 0; step < total; step++) {
    let best = null;
    let fallback = null;
    for (const it of items) {
      it.current += it.weight;
      if (it.left === 0) continue;
      if (it.ad.adId === prev) {
        if (!fallback || better(it, fallback)) fallback = it;
      } else if (!best || better(it, best)) best = it;
    }
    const pick = best ?? fallback;
    pick.current -= total;
    pick.left -= 1;
    prev = pick.ad.adId;
    seq.push(pick.ad);
  }

  const same = (a, b) => a.adId === b.adId;
  // Wrap-around: last and first are neighbours when the loop repeats. Move the last play to the
  // earliest gap whose neighbours are both different ads (keeps everything else in order).
  if (seq.length > 2 && same(seq[seq.length - 1], seq[0])) {
    const x = seq.pop();
    const p = seq.findIndex((_, i) => i > 0 && !same(seq[i - 1], x) && !same(seq[i], x));
    seq.splice(p > 0 ? p : seq.length, 0, x);
  }
  return seq;
}

/** Convenience: active ads at `date` in `timeZone`, then the loop. `isPlayable(ad)` lets players skip uncached media. */
export function currentLoop(ads, { date = new Date(), timeZone = 'UTC', isPlayable = () => true } = {}) {
  const now = nowParts(date, timeZone);
  return buildLoop(ads.filter((ad) => isActive(ad, now) && isPlayable(ad)));
}
