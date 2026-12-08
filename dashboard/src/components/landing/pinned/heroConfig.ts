/**
 * Tunable constants for the cinematic hero. Change the feel here, not in the hook.
 * Colours/fonts reach CSS as custom properties set by PinnedHero.tsx.
 */

export const HERO_COLORS = {
  blue: '#0B43B5',
  blueDeep: '#06298a',
  pink: '#E9468F',
  violet: '#7c3aed',
};

export const HERO_FONT = "'Anton', 'Bebas Neue', 'League Gothic', Impact, sans-serif";

/** Scroll runway of the pinned wrapper (vh). Scroll distance = value - 100. Kept short so the user is never held. */
export const PIN_VH = { desktop: 230, mobile: 180 };

/** Scrub smoothing passed to ScrollTrigger (seconds of lag). */
export const SCRUB = 0.7;

/**
 * Fit-text: the longest headline line is sized to targetVw of the viewport width (bleeds off both edges),
 * limited so the stack roughly fits the free height (heightSlack lets it run slightly over; the bottom row
 * sits above it). navGap + pill keep the first line clear of the floating nav and the pink pill.
 */
export const FIT = { targetVw: 104, heightSlack: 1.12, lineHeight: 0.82, navGap: 20, pill: 26, bottomRow: 120 };

/** Timeline windows as fractions of scroll progress (0 to 1). */
export const T = {
  cards: [0, 0.75],
  headline: [0, 0.8],
  release: [0.62, 1],
} as const;

/**
 * Scroll motion of the cards. x/y in vw/vh, rotateY in degrees (3D), `speed` scales how far each card
 * travels (parallax depth). Mouse `depth` is the pixel range of the pointer parallax.
 */
export const CARDS = {
  left: { x: -19, y: -12, rotateZ: -9, rotateY: 22, scale: 1.08, speed: 0.8, depth: 26, from: { x: -42, y: 8, rotateY: 60 }, delay: 0.05 },
  center: { x: 0, y: -4, rotateZ: 0, rotateY: 0, scale: 1.2, speed: 1, depth: 14, from: { x: 0, y: 70, rotateY: -25 }, delay: 0.22 },
  right: { x: 19, y: 6, rotateZ: 9, rotateY: -22, scale: 1.08, speed: 0.9, depth: 38, from: { x: 42, y: -8, rotateY: -60 }, delay: 0.14 },
};

/** Distances on tablet/mobile are multiplied by this. */
export const MOBILE_DISTANCE = 0.55;

/** Background typography (pink echo) slides, vw: [from, to]. Opposite directions, different rates. */
export const GHOST = { a: [-7, 5], b: [9, -4] };
/** Which headline lines (index) get an echo, and per-line sideways nudge (vw). */
export const GHOST_LINES = [1, 3];
export const LINE_SHIFT: Record<number, number> = { 2: -4, 3: 5 };

export const HEADLINE_PUSH = { scale: 1.06, yVh: 1 };

/** Floating idle motion per card: [yPx, seconds]. */
export const FLOAT = { left: [10, 4.2], center: [14, 5], right: [9, 3.8] };

export const ENTRY = {
  wordStagger: 0.07,
  wordDuration: 0.95,
  ease: 'power4.out',
  cardDuration: 1.3,
};

export const COPY = {
  announce: 'Real screens. Real places. Proof of every play. Start advertising →',
  /** ELB's original H1, broken by meaning. */
  h1: 'Put your brand on the screens your customers see.',
  lines: ['PUT YOUR BRAND', 'ON THE SCREENS', 'YOUR CUSTOMERS', 'SEE.'] as const,
  lead: 'Upload a photo or video, we approve it, and it plays on TV screens in busy places. Track every single play from your own portal.',
  cta: 'Start advertising',
  how: 'How it works',
};

/** Sample creatives shown on the floating cards (illustrative, not customer ads). */
export const ADS = {
  left: { venue: 'Salon', title: 'GLOW WEEK', sub: '30% off every cut', cta: 'Book now', from: '#f472b6', to: '#7c3aed', accent: '#fde68a' },
  center: { venue: 'Café', title: 'FRESH BAKES', sub: 'Daily from 7am', cta: 'Order now', from: '#fbbf24', to: '#dc2626', accent: '#fff7ed' },
  right: { venue: 'Gym', title: 'WEEK FREE', sub: 'Join this month', cta: 'Sign up', from: '#22d3ee', to: '#1d4ed8', accent: '#a7f3d0' },
};
