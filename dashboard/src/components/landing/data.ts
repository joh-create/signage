/**
 * Illustrative demo data for the landing-page mockups (TV, bento, live dashboard,
 * testimonials). None of this is real customer data. Replace the testimonials with real,
 * permission-cleared quotes before launch.
 */

export interface TvAd {
  id: 'salon' | 'cafe' | 'gym' | 'clinic';
  brand: string;
  kicker: string;
  title: string;
  accent: string;
  offer: string;
  cta: string;
  qrLabel: string;
  tone: string;
  ref: string;
  glowColor: string;
  accentColor: string;
}

export const TV_ADS: TvAd[] = [
  {
    id: 'salon',
    brand: 'Studio Nine Salon',
    kicker: 'This weekend',
    title: 'Fresh cuts,',
    accent: 'fresh you.',
    offer: '30% off colour · Sat & Sun',
    cta: 'Visit us today',
    qrLabel: 'SCAN FOR OFFER',
    tone: 'tv-ad-salon',
    ref: 'ELB-SALN-007',
    glowColor: 'rgb(244 114 182 / 0.52)',
    accentColor: '#fbcfe8',
  },
  {
    id: 'cafe',
    brand: 'Bean & Brew Café',
    kicker: 'Now brewing',
    title: 'Your morning,',
    accent: 'brewed.',
    offer: 'Buy 1 get 1 · 7 to 11am',
    cta: 'Visit us today',
    qrLabel: 'SCAN TO ORDER',
    tone: 'tv-ad-cafe',
    ref: 'ELB-CAFE-014',
    glowColor: 'rgb(245 158 11 / 0.52)',
    accentColor: '#fde68a',
  },
  {
    id: 'gym',
    brand: 'IronHouse Gym',
    kicker: 'New members',
    title: 'Stronger',
    accent: 'every day.',
    offer: 'First week free',
    cta: 'Visit us today',
    qrLabel: 'SCAN TO JOIN',
    tone: 'tv-ad-gym',
    ref: 'ELB-GYM-021',
    glowColor: 'rgb(16 185 129 / 0.52)',
    accentColor: '#a7f3d0',
  },
  {
    id: 'clinic',
    brand: 'CityCare Clinic',
    kicker: 'Health first',
    title: 'Care that comes',
    accent: 'to you.',
    offer: 'Free check-up Mondays',
    cta: 'Visit us today',
    qrLabel: 'SCAN TO BOOK',
    tone: 'tv-ad-clinic',
    ref: 'ELB-CARE-009',
    glowColor: 'rgb(56 189 248 / 0.52)',
    accentColor: '#bae6fd',
  },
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
export const FEED_ADS = ['ELB-CAFE-014', 'ELB-SALN-007', 'ELB-GYM-021', 'ELB-CARE-009'];

export type FeedEventKind = 'PLAY' | 'APPROVED' | 'ONLINE';

export interface LiveFeedTemplate {
  kind: FeedEventKind;
  screen: string;
  ad: string;
  location: string;
}

export const LIVE_FEED_POOL: LiveFeedTemplate[] = [
  { kind: 'PLAY', screen: 'Screen 3', ad: 'ELB-CAFE-014', location: 'Main Street' },
  { kind: 'APPROVED', screen: 'Screen 7', ad: 'ELB-SALN-007', location: 'City Mall' },
  { kind: 'PLAY', screen: 'Screen 1', ad: 'ELB-GYM-021', location: 'Bus Stand' },
  { kind: 'ONLINE', screen: 'Screen 5', ad: 'ELB-CARE-009', location: 'Food Court' },
  { kind: 'PLAY', screen: 'Screen 2', ad: 'ELB-CAFE-014', location: 'Metro Gate' },
  { kind: 'APPROVED', screen: 'Screen 4', ad: 'ELB-GYM-021', location: 'Market Square' },
  { kind: 'PLAY', screen: 'Screen 8', ad: 'ELB-SALN-007', location: 'Clinic Road' },
  { kind: 'ONLINE', screen: 'Screen 6', ad: 'ELB-CAFE-014', location: 'Tech Park' },
];

export const HOURLY_PLAYS: number[] = [
  14, 10, 8, 6, 9, 18, 42, 86, 148, 210, 265, 294,
  328, 312, 278, 290, 344, 412, 468, 492, 438, 316, 168, 54,
];

export const INDIA_CITIES = [
  { id: 'delhi', name: 'Delhi', x: 102, y: 54, screens: 28 },
  { id: 'mumbai', name: 'Mumbai', x: 64, y: 126, screens: 34 },
  { id: 'hyderabad', name: 'Hyderabad', x: 112, y: 138, screens: 26 },
  { id: 'bengaluru', name: 'Bengaluru', x: 96, y: 174, screens: 22 },
  { id: 'chennai', name: 'Chennai', x: 128, y: 174, screens: 16 },
];

export const INDIA_ARCS: [string, string][] = [
  ['delhi', 'mumbai'],
  ['delhi', 'hyderabad'],
  ['mumbai', 'hyderabad'],
  ['hyderabad', 'bengaluru'],
  ['bengaluru', 'chennai'],
];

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
/** Example screen pins for the Why ELB map card (percent of the map box; `side` = label side). */
export const MAP_POINTS = [
  { x: 9, y: 22, name: 'Main Street', live: true, side: 'r' },
  { x: 44, y: 38, name: 'Bus Stand', live: true, side: 'r' },
  { x: 19, y: 56, name: 'City Mall', live: true, side: 'r' },
  { x: 40, y: 66, name: 'Food Court', live: false, side: 'r' },
  { x: 11, y: 86, name: 'Metro Gate', live: true, side: 'r' },
] as const;

export const TESTIMONIALS = [
  { quote: 'We ran our weekend offer on four screens near the shop. People walked in quoting the exact price from the ad.', name: 'Priya Raman', business: 'Bean & Brew Café', metric: '+32% footfall', initials: 'PR' },
  { quote: 'The proof-of-play report is what sold me. I can see every play, by screen and by hour, and I finally know what I paid for.', name: 'Arjun Mehta', business: 'IronHouse Gym', metric: '18,400 plays logged', initials: 'AM' },
  { quote: 'Upload, approval, live. It took less than a day and I never had to call anyone.', name: 'Sana Qureshi', business: 'Studio Nine Salon', metric: 'Live in 1 day', initials: 'SQ' },
];

export const AVATAR_STACK = ['PR', 'AM', 'SQ', 'KD'];
