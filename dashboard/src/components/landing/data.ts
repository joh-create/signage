/**
 * Illustrative demo data for the landing-page mockups (TV, bento, live dashboard,
 * testimonials). None of this is real customer data. Replace the testimonials with real,
 * permission-cleared quotes before launch.
 */

export interface TvAd { brand: string; kicker: string; title: string; accent: string; offer: string; tone: string; ref: string }

export const TV_ADS: TvAd[] = [
  { brand: 'Bean & Brew Café', kicker: 'Now brewing', title: 'Morning', accent: 'flat whites', offer: '2 for ₹199 before 11am', tone: 'tv-ad-cafe', ref: 'ELB-CAFE-014' },
  { brand: 'Studio Nine Salon', kicker: 'This weekend', title: 'Fresh cuts,', accent: 'fresh you', offer: '30% off colour · Sat & Sun', tone: 'tv-ad-salon', ref: 'ELB-SALN-007' },
  { brand: 'IronHouse Gym', kicker: 'New members', title: 'First month', accent: 'on us', offer: 'Join by Sunday · Main street', tone: 'tv-ad-gym', ref: 'ELB-GYM-021' },
];

export const TRUST_BRANDS = ['Bean & Brew', 'Studio Nine', 'IronHouse', 'CityCare Clinic', 'Green Basket', 'MedPlus Corner', 'Urban Threads', 'Spice Route'];

export type Range = '7D' | '14D' | '30D';

/** Deterministic pseudo-random series so the charts look organic but never jump between renders. */
function series(n: number, base: number, swing: number, seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, (_, i) => {
    const weekly = Math.sin((i / 7) * Math.PI * 2 - 1) * swing * 0.45;
    const trend = (i / n) * swing * 0.6;
    return Math.round(base + weekly + trend + (rnd() - 0.5) * swing * 0.6);
  });
}

const DAY = 86_400_000;
const END = Date.UTC(2026, 11, 6);
const labels = (n: number) =>
  Array.from({ length: n }, (_, i) => new Date(END - (n - 1 - i) * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }));

export const DASH_DATA: Record<Range, { labels: string[]; plays: number[]; screens: number; delta: number }> = {
  '7D': { labels: labels(7), plays: series(7, 380, 120, 7), screens: 4, delta: 12 },
  '14D': { labels: labels(14), plays: series(14, 350, 130, 14), screens: 5, delta: 9 },
  '30D': { labels: labels(30), plays: series(30, 320, 140, 30), screens: 6, delta: 18 },
};

export const PLAYS_BY_SCREEN = [
  { name: 'Screen 3 · Main street', value: 1284 },
  { name: 'Screen 7 · City mall', value: 962 },
  { name: 'Screen 1 · Bus stand', value: 611 },
  { name: 'Screen 5 · Food court', value: 448 },
];

export const NETWORK_HEALTH = [
  { name: 'Online', value: 41, color: 'var(--elb-emerald-400)' },
  { name: 'Pairing', value: 3, color: 'var(--elb-violet-300)' },
  { name: 'Offline', value: 2, color: 'var(--elb-rose-400)' },
];

export const FEED_SCREENS = ['Screen 3 · Main street', 'Screen 7 · City mall', 'Screen 1 · Bus stand', 'Screen 5 · Food court', 'Screen 2 · Metro gate'];
export const FEED_ADS = ['ELB-CAFE-014', 'ELB-SALN-007', 'ELB-GYM-021', 'ELB-CAFE-011'];

/** Proof-of-play bars in the bento card. */
export const BENTO_BARS: Record<'7D' | '30D', { label: string; value: number }[]> = {
  '7D': [
    { label: 'Mon', value: 312 }, { label: 'Tue', value: 388 }, { label: 'Wed', value: 354 }, { label: 'Thu', value: 471 },
    { label: 'Fri', value: 436 }, { label: 'Sat', value: 538 }, { label: 'Sun', value: 414 },
  ],
  '30D': [
    { label: 'W1', value: 2410 }, { label: 'W2', value: 2688 }, { label: 'W3', value: 2955 }, { label: 'W4', value: 3270 },
  ],
};

/** Stylised map points (percent of the card). */
export const MAP_POINTS = [
  { x: 22, y: 34, name: 'Main street', live: true }, { x: 41, y: 58, name: 'City mall', live: true },
  { x: 63, y: 30, name: 'Bus stand', live: true }, { x: 74, y: 66, name: 'Food court', live: false },
  { x: 33, y: 78, name: 'Metro gate', live: true }, { x: 84, y: 42, name: 'Clinic road', live: true },
  { x: 55, y: 46, name: 'Market square', live: true },
];

export const TESTIMONIALS = [
  { quote: 'We ran our weekend offer on four screens near the shop. People walked in quoting the exact price from the ad.', name: 'Priya Raman', business: 'Bean & Brew Café', metric: '+32% footfall', initials: 'PR' },
  { quote: 'The proof-of-play report is what sold me. I can see every play, by screen and by hour, and I finally know what I paid for.', name: 'Arjun Mehta', business: 'IronHouse Gym', metric: '18,400 plays logged', initials: 'AM' },
  { quote: 'Upload, approval, live. It took less than a day and I never had to call anyone.', name: 'Sana Qureshi', business: 'Studio Nine Salon', metric: 'Live in 1 day', initials: 'SQ' },
];

export const AVATAR_STACK = ['PR', 'AM', 'SQ', 'KD'];
