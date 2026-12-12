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
export const FIT = { targetVw: 96, heightSlack: 1, lineHeight: 0.82, navGap: 20, pill: 26, bottomRow: 150 };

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
  left: { x: -0.5, y: -11, rotateZ: -9, rotateY: 14, scale: 1.05, speed: 1, depth: 22, from: { x: -46, y: 10, rotateY: 55 }, delay: 0.3 },
  center: { x: 0, y: -5, rotateZ: 0, rotateY: 0, scale: 1.16, speed: 1, depth: 12, from: { x: 0, y: 64, rotateY: -20 }, delay: 0 },
  right: { x: 0.5, y: -4, rotateZ: 9, rotateY: -14, scale: 1.05, speed: 1, depth: 30, from: { x: 46, y: -10, rotateY: -55 }, delay: 0.55 },
};

/** Distances on tablet/mobile are multiplied by this. */
export const MOBILE_DISTANCE = 0.55;

/** Background typography (pink echo) slides, vw: [from, to]. Opposite directions, different rates. */
export const GHOST = { a: [-5, 4], b: [7, -3] };
/** Which headline lines (index) get an echo, and per-line sideways nudge (vw). */
export const GHOST_LINES = [1, 3];
export const LINE_SHIFT: Record<number, number> = { 2: -2, 3: 2.5 };

export const HEADLINE_PUSH = { scale: 1.06, yVh: 1 };

/** Floating idle motion per card: [yPx, seconds]. */
export const FLOAT = { left: [10, 4.2], center: [14, 5], right: [9, 3.8] };

/** Opening sequence (seconds on the entry timeline): background, headline, pink echo, centre, left, right, copy. */
export const ENTRY = {
  bg: 0,
  words: 0.15,
  wordStagger: 0.06,
  wordDuration: 0.9,
  ghost: 0.75,
  cards: 0.8,
  cardDuration: 1.1,
  copy: 1.5,
  ease: 'power4.out',
};

export const COPY = {
  announce: 'Real screens. Real places. Proof of every play. Start advertising →',
  /** ELB's original H1, broken by meaning. */
  h1: 'Put your brand on the screens your customers see.',
  lines: ['PUT YOUR BRAND', 'ON THE SCREENS', 'YOUR CUSTOMERS', 'SEE.'] as const,
  left: 'Put your ad on TV screens in cafés, salons, gyms and malls.',
  right: 'Approved by a real person, tracked play by play in your own portal.',
  cta: 'Start advertising',
  how: 'How it works',
  badgeLeft: 'Live on 40+ screens across the city',
  badgeRight: 'Every play timestamped',
};

/**
 * Sample creatives shown on the floating screens. Photos live in public/hero-photos (4:5, 960x870,
 * webp + jpg). `pos` is the object-position crop; `tint` colours the text scrim. See CREDITS.md.
 */
export const ADS = {
  left: { venue: 'Salon', title: 'GLOW WEEK', sub: '30% off every cut', cta: 'Book now', photo: '/hero-photos/salon', alt: 'Shampoo, brush, towel and candles on a salon counter', pos: '50% 50%', tint: '70 20 120' },
  center: { venue: 'Restaurant', title: 'FRESH SLICES', sub: 'Hot from the oven', cta: 'Order now', photo: '/hero-photos/restaurant', alt: 'A wood-fired pizza topped with rocket, tomato and shaved parmesan', pos: '50% 50%', tint: '120 24 16' },
  right: { venue: 'Gym', title: 'WEEK FREE', sub: 'Join this month', cta: 'Sign up', photo: '/hero-photos/gym', alt: 'Athlete resting hands on a rack of dumbbells in a gym', pos: '50% 50%', tint: '10 30 120' },
};
