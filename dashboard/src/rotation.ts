// TypeScript copy of backend/public/player/rotation.js (docs/rotation-v2.md). Keep the logic identical —
// the dashboard uses it only to preview what a screen's loop looks like right now.

export interface RotationAd {
  adId: number;
  priority?: number;
  playsPerLoop?: number;
  days?: number[];
  startTime?: string | null;
  endTime?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface NowParts {
  /** YYYY-MM-DD */
  date: string;
  /** 1 = Mon … 7 = Sun */
  day: number;
  /** minutes since midnight */
  minutes: number;
}

const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Wall-clock parts of `date` in an IANA timezone (falls back to UTC on an unknown zone). */
export function nowParts(date: Date = new Date(), timeZone = 'UTC'): NowParts {
  let parts: Intl.DateTimeFormatPart[];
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
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hour = Number(get('hour')) % 24;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    day: WEEKDAY[get('weekday')],
    minutes: hour * 60 + Number(get('minute')),
  };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};
const prevDay = (day: number) => (day === 1 ? 7 : day - 1);

/** Whether an ad's run rules allow it to play at `now`. */
export function isActive(ad: RotationAd, now: NowParts): boolean {
  if (ad.startDate && now.date < ad.startDate) return false;
  if (ad.endDate && now.date > ad.endDate) return false;
  const days = ad.days && ad.days.length ? ad.days : [1, 2, 3, 4, 5, 6, 7];
  const onDay = (d: number) => days.includes(d);

  if (ad.startTime == null || ad.endTime == null) return onDay(now.day);
  const start = toMinutes(ad.startTime);
  const end = toMinutes(ad.endTime);
  const t = now.minutes;
  if (start === end) return onDay(now.day);
  if (start < end) return onDay(now.day) && t >= start && t < end;
  // Window crosses midnight: the part after midnight belongs to the previous day's window.
  return (onDay(now.day) && t >= start) || (onDay(prevDay(now.day)) && t < end);
}

const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/**
 * One loop (smooth weighted round-robin) — must match backend/public/player/rotation.js exactly.
 * Each ad appears playsPerLoop times, spread evenly; ties go to higher priority, then lower adId.
 * Avoids the same ad back-to-back (including last → first when the loop repeats) when possible.
 */
export function buildLoop<T extends RotationAd>(ads: T[]): T[] {
  const items = ads.map((ad) => {
    const weight = clampInt(ad.playsPerLoop, 1, 10, 1);
    return { ad, weight, left: weight, priority: clampInt(ad.priority, 1, 10, 5), current: 0 };
  });
  type Item = (typeof items)[number];
  const total = items.reduce((s, it) => s + it.weight, 0);
  const better = (a: Item, b: Item) =>
    a.current !== b.current ? a.current > b.current : a.priority !== b.priority ? a.priority > b.priority : a.ad.adId < b.ad.adId;

  const seq: T[] = [];
  let prev: number | null = null;
  for (let step = 0; step < total; step++) {
    let best: Item | null = null;
    let fallback: Item | null = null;
    for (const it of items) {
      it.current += it.weight;
      if (it.left === 0) continue;
      if (it.ad.adId === prev) {
        if (!fallback || better(it, fallback)) fallback = it;
      } else if (!best || better(it, best)) best = it;
    }
    const pick = (best ?? fallback)!;
    pick.current -= total;
    pick.left -= 1;
    prev = pick.ad.adId;
    seq.push(pick.ad);
  }

  const same = (a: T, b: T) => a.adId === b.adId;
  // Wrap-around: move the last play to the earliest gap whose neighbours both differ.
  if (seq.length > 2 && same(seq[seq.length - 1], seq[0])) {
    const x = seq.pop()!;
    const p = seq.findIndex((_, i) => i > 0 && !same(seq[i - 1], x) && !same(seq[i], x));
    seq.splice(p > 0 ? p : seq.length, 0, x);
  }
  return seq;
}
