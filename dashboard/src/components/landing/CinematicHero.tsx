import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Coffee, Dumbbell, Scissors, ShoppingBag, ShoppingCart, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { LayoutGroup, motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform } from 'framer-motion';
import { CAMPAIGNS, type CampaignId } from './heroCampaigns';
import { CurvedShowcase } from './CurvedShowcase';
import { useMediaQuery } from './kit';
import { ParticleWord } from './ParticleWord';
import { ParticleStatement, STATEMENT } from './ParticleStatement';
import { usePrefersReducedMotion, useVisibilityActive } from './motion';

/**
 * Cinematic hero, one director with separate rhythms:
 *   headline          the last word is particle typography (ParticleWord, 3s cycle); each time it changes,
 *                     the mint emphasis moves to another part of the headline (EMPHASIS)
 *   curved wall       CurvedShowcase: a concave three-panel display; campaigns travel right wing -> centre -> left wing.
 *                     A new campaign every SLIDE_MS (or on a pill / thumbnail / arrow click); the centre ad reveals
 *                     heading word by word -> accent words turn colour -> copy rises -> CTA scales in
 *   brand statement   scroll-linked. On desktop the hero is pinned (sticky) for ~1.8 viewports of scroll:
 *                       0.05-0.18  copy fades left, background dims, the TV drifts outward
 *                       0.16-0.86  "REAL SCREENS. / PEOPLE. / STORIES." builds from particles, holds, disperses
 *                       0.80-0.93  the hero returns, then the pin releases into the next section
 *                     Phones/tablets get the same statement in a short pinned panel after the hero.
 * Clocks pause while the statement is on screen, when the hero is off screen, or the tab is hidden.
 * Reduced motion: no pin, no particles; plain fades and a static statement.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const PHRASES = ['glow.', 'discover.', 'remember.', 'connect.', 'actually see.'];
/** Headline words (line, word) that carry the mint emphasis while each phrase is showing. */
const HEADLINE = [['Your', 'brand,'], ['on', 'the', 'screens'], ['people']];
const EMPHASIS: string[][] = [
  ['1-0', '1-1', '1-2'], // glow.          -> on the screens
  ['0-1'], //               discover.      -> brand
  ['2-0'], //               remember.      -> people
  ['1-2'], //               connect.       -> screens
  ['0-0', '0-1'], //        actually see.  -> Your brand
];
const SLIDE_MS = 6000;
const THUMBS = 4;
/** Scroll choreography keyframes (pinned-section progress). */
const OUT = [0.05, 0.18, 0.8, 0.93];
const ICONS: Record<CampaignId, LucideIcon> = { cafe: Coffee, salon: Scissors, gym: Dumbbell, mall: ShoppingBag, restaurant: UtensilsCrossed, retail: ShoppingCart };

/* ------------------------------------------------------------------ director */
/** Current campaign; advances every SLIDE_MS while enabled. `go` jumps (and restarts the clock). */
function useDirector(enabled: boolean) {
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const id = window.setTimeout(() => setSlide((s) => (s + 1) % CAMPAIGNS.length), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [enabled, slide]);
  const go = useCallback((i: number) => setSlide(i), []);
  return { slide, go };
}

/** Decode every campaign image before the carousel starts, so a swap never flashes. */
function usePreloaded() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const loads = CAMPAIGNS.map((c) => {
      const img = new Image();
      img.src = `${c.photo}.webp`;
      return img.decode().catch(() => undefined);
    });
    const guard = new Promise((r) => window.setTimeout(r, 4000));
    Promise.race([Promise.all(loads), guard]).then(() => alive && setReady(true));
    return () => { alive = false; };
  }, []);
  return ready;
}

/* ------------------------------------------------------------------ hero */
export function CinematicHero() {
  const ref = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const active = useVisibilityActive(ref); // also false while the tab is hidden
  const reduced = usePrefersReducedMotion();
  const small = useMediaQuery('(max-width: 639px)');
  const fine = useMediaQuery('(hover: hover) and (pointer: fine) and (min-width: 768px)');
  const desktop = useMediaQuery('(min-width: 1024px) and (min-height: 600px)');
  const lowPower = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4;
  const lite = small || lowPower;
  const motionOn = !reduced;
  const pinned = desktop && motionOn; // desktop: the hero itself is the scroll timeline
  const panel = !desktop && motionOn; // phones/tablets: a short pinned statement panel after the hero

  /* scroll timelines */
  const { scrollYProgress: heroP } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const { scrollYProgress: panelP } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
  const heroStatement = useTransform(heroP, [0.16, 0.86], [0, 1]);
  const panelStatement = useTransform(panelP, [0.04, 0.96], [0, 1]);
  const [inStatement, setInStatement] = useState(false);
  useMotionValueEvent(heroP, 'change', (v) => {
    const on = pinned && v > OUT[0] && v < OUT[3];
    setInStatement((was) => (was === on ? was : on));
  });

  // choreography: copy steps aside, the showcase drifts outward and recedes, the background dims
  const dimO = useTransform(heroP, OUT, [0, 1, 1, 0]);
  const copyO = useTransform(heroP, OUT, [1, 0, 0, 1]);
  const copyX = useTransform(heroP, OUT, [0, -70, -70, 0]);
  const tvO = useTransform(heroP, OUT, [1, 0.05, 0.05, 1]);
  const tvX = useTransform(heroP, OUT, ['0%', '22%', '22%', '0%']);
  const tvS = useTransform(heroP, OUT, [1, 0.84, 0.84, 1]);

  const ready = usePreloaded();
  const { slide, go } = useDirector(active && ready && !inStatement); // reduced motion still rotates, with plain fades
  const thumbs = Array.from({ length: THUMBS }, (_, k) => (slide + k) % CAMPAIGNS.length);

  // headline emphasis follows the particle word
  const [phrase, setPhrase] = useState(0);
  const emphasis = EMPHASIS[phrase % EMPHASIS.length];

  /* pointer tilt (small: the TV keeps its 3-5 degree pose) */
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 70, damping: 18 });
  const sy = useSpring(py, { stiffness: 70, damping: 18 });
  const tiltY = useTransform(sx, [-0.5, 0.5], [-2.5, 2.5]);
  const tiltX = useTransform(sy, [-0.5, 0.5], [1.5, -1.5]);
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!fine || !motionOn || inStatement) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => { px.set(0); py.set(0); };

  const rise = (delay: number) => ({
    initial: motionOn ? { opacity: 0, y: 24 } : false,
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease: EASE },
  } as const);

  const tilt = motionOn && fine && !lite;
  const float = motionOn && active && !lite && !inStatement;
  const out = <T,>(v: T) => (pinned ? v : undefined);
  let order = 0;

  return (
    <section
      ref={ref}
      className={`lp-hero cx ${pinned ? 'is-pinned' : ''} ${inStatement ? 'is-statement' : ''} ${lite ? 'cx--lite' : ''} ${active ? '' : 'is-paused'}`}
      id="top"
      tabIndex={-1}
      aria-labelledby="cx-title"
    >
      <div className="cx-sticky">
        <div className="cx-bg" aria-hidden="true">
          <motion.i className="cx-light cx-light--v" animate={motionOn && active && !lite ? { x: [0, 50, 0], y: [0, 30, 0] } : undefined} transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.i className="cx-light cx-light--m" animate={motionOn && active && !lite ? { x: [0, -40, 0], y: [0, -24, 0] } : undefined} transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }} />
          <i className="cx-grain" />
        </div>

        <div className="lp-container cx-inner">
          <motion.div className="cx-copy" style={out({ opacity: copyO, x: copyX })}>
            <motion.p className="cx-eyebrow" {...rise(0.25)}>
              <span className="cx-eyebrow-dot" />Screen advertising network
            </motion.p>
            <h1 id="cx-title" className="cx-h1" aria-label="Your brand, on the screens people actually see.">
              {HEADLINE.map((line, li) => (
                <span key={li} className="cx-line" aria-hidden="true">
                  <motion.span className="cx-line-in" initial={motionOn ? { y: '110%' } : false} animate={{ y: '0%' }} transition={{ duration: 0.95, delay: 0.35 + li * 0.12, ease: EASE }}>
                    {line.map((w, wi) => {
                      const k = `${li}-${wi}`;
                      const n = order++;
                      return (
                        <span key={k}>
                          {wi > 0 && ' '}
                          <span className={`cx-hw ${emphasis.includes(k) ? 'is-on' : ''}`} style={{ transitionDelay: `${n * 70}ms` }}>{w}</span>
                        </span>
                      );
                    })}
                  </motion.span>
                </span>
              ))}
              <span className="cx-line cx-line--word" aria-hidden="true">
                <motion.span className="cx-line-in" initial={motionOn ? { opacity: 0, y: 24 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.95, delay: 0.35 + HEADLINE.length * 0.12, ease: EASE }}>
                  <ParticleWord phrases={PHRASES} running={active && ready} paused={inStatement} lite={lite} reduced={reduced} onIndex={setPhrase} />
                </motion.span>
              </span>
            </h1>
            <motion.p className="cx-lead" {...rise(0.95)}>
              Advertise across cafés, salons, gyms, malls, restaurants and retail. Every placement approved, every play tracked.
            </motion.p>
            <motion.div className="cx-ctas" {...rise(1.1)}>
              <Link to="/register" className="cx-btn cx-btn--primary">Start advertising<ArrowRight size={18} aria-hidden /></Link>
              <a href="#how" className="cx-btn cx-btn--ghost">Explore the network</a>
            </motion.div>
          </motion.div>

          <div className="cx-stage" onPointerMove={onMove} onPointerLeave={onLeave}>
            {/* category pills: the active one follows the campaign on air */}
            <motion.div className="cx-cats" role="group" aria-label="Venue categories" style={out({ opacity: copyO })} {...rise(0.7)}>
              <LayoutGroup id="cx-cats">
                {CAMPAIGNS.map((c, i) => {
                  const Icon = ICONS[c.id];
                  const on = i === slide;
                  return (
                    <button key={c.id} type="button" className={`cx-cat ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => go(i)}>
                      {on && <motion.span layoutId="cx-cat-ind" className="cx-cat-ind" transition={motionOn ? { type: 'spring', stiffness: 380, damping: 32 } : { duration: 0 }} />}
                      <Icon size={13} aria-hidden />
                      <span>{c.category}</span>
                    </button>
                  );
                })}
              </LayoutGroup>
            </motion.div>

            {/* the curved advertising wall */}
            <motion.div className="cx-tv-out" style={out({ x: tvX, scale: tvS, opacity: tvO })}>
              <motion.div className="cx-tv" initial={motionOn ? { opacity: 0, y: 50, scale: 0.94 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1.1, delay: 0.55, ease: EASE }}>
                <motion.div animate={float ? { y: [0, -5, 0] } : undefined} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}>
                  <CurvedShowcase slide={slide} go={go} motionOn={motionOn} tiltY={tilt ? tiltY : undefined} tiltX={tilt ? tiltX : undefined} sweepKey={slide} />
                </motion.div>
              </motion.div>
            </motion.div>

            {/* up-next strip: the first thumbnail is on air; click any to switch */}
            <motion.div className="cx-thumbs" role="group" aria-label="Campaigns" style={out({ opacity: copyO })} {...rise(1.3)}>
              {thumbs.map((i, k) => {
                const c = CAMPAIGNS[i];
                return (
                  <motion.button
                    layout={motionOn ? 'position' : false}
                    key={c.id}
                    type="button"
                    className={`cx-thumb ${k === 0 ? 'is-on' : ''}`}
                    aria-pressed={k === 0}
                    aria-label={`Show the ${c.category.toLowerCase()} campaign`}
                    onClick={() => go(i)}
                    transition={{ duration: 0.6, ease: EASE }}
                  >
                    <img src={`${c.photo}.webp`} alt="" width={160} height={90} loading="lazy" decoding="async" draggable={false} />
                    <span>{c.category}</span>
                  </motion.button>
                );
              })}
            </motion.div>
          </div>
        </div>

        {/* desktop brand statement: dim + particle typography, both scroll-linked */}
        {pinned && (
          <>
            <motion.div className="cx-dim" aria-hidden="true" style={{ opacity: dimO }} />
            <ParticleStatement progress={heroStatement} lite={lite} className="cx-st-canvas--hero" />
          </>
        )}
      </div>

      {/* phones/tablets: the same statement in its own short pinned panel */}
      <div ref={trackRef} className={`cx-st-track ${panel ? '' : 'is-off'}`} aria-hidden="true">
        {panel && (
          <div className="cx-st-panel">
            <ParticleStatement progress={panelStatement} lite={lite} />
          </div>
        )}
      </div>

      {reduced ? (
        <p className="cx-st-static">
          {STATEMENT.map(([a, b]) => <span key={b}>{a} <em>{b}</em></span>)}
        </p>
      ) : (
        <p className="sr-only">{STATEMENT.map(([a, b]) => `${a} ${b}`).join(' ')}</p>
      )}
    </section>
  );
}
