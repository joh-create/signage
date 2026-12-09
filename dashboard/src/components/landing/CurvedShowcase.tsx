import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AnimatePresence, motion, type MotionStyle, type MotionValue } from 'framer-motion';
import { CAMPAIGNS, type Campaign } from './heroCampaigns';

/**
 * Curved advertising wall: a concave display built from three joined 3D panels (a centre panel and two
 * wings turned inward, so their outer edges come toward the viewer), with one continuous neon frame.
 *
 * The six campaigns are cards that live on the wall at "slots", relative to the campaign on air:
 *   0      centre, facing the viewer, full ad (venue, LIVE, headline, copy, CTA)
 *   -1/+1  previous / next, on the left / right wing, turned with it; compact ad (venue + headline)
 *   -2/+2  just past the wing edges, faded out (where cards leave and enter)
 *   3      behind the centre, faded out (how the last card travels round to the other side)
 * Advancing moves every card one slot left, so each move is to a neighbouring slot: smooth, never a swap.
 * Geometry is in fractions of the wall width W (measured), so it scales with the layout.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const WING_DEG = 34;
const SEG = { center: 0.6, wing: 0.19, height: 0.35 };
const COS = Math.cos((WING_DEG * Math.PI) / 180);
const SIN = Math.sin((WING_DEG * Math.PI) / 180);

type Slot = -2 | -1 | 0 | 1 | 2 | 3;
const slotOf = (i: number, active: number, n: number): Slot => {
  const r = (i - active + n) % n;
  if (r === 0) return 0;
  if (r === 1) return 1;
  if (r === 2) return 2;
  if (r === n - 1) return -1;
  if (r === n - 2) return -2;
  return 3;
};

function pose(s: Slot, W: number) {
  const wingMid = SEG.center / 2 + (SEG.wing / 2) * COS; // centre x of a wing (projected), in W
  const lift = 0.014; // side cards float just off the wing surface, along its normal
  const wingZ = (SEG.wing / 2) * SIN + lift * COS; // depth of a wing's middle (+ lift)
  const liftX = lift * SIN;
  const p = (w: number, h: number, x: number, z: number, rotateY: number, opacity: number) => ({
    width: w * W, height: h * W, x: x * W - (w * W) / 2, y: -(h * W) / 2, z: z * W, rotateY, opacity,
  });
  switch (s) {
    case 0: return p(0.56, 0.315, 0, 0.012, 0, 1);
    case -1: return p(SEG.wing * 0.9, SEG.height * 0.84, -wingMid + liftX, wingZ, WING_DEG, 1);
    case 1: return p(SEG.wing * 0.9, SEG.height * 0.84, wingMid - liftX, wingZ, -WING_DEG, 1);
    case -2: return p(0.1, 0.22, -(SEG.center / 2 + SEG.wing * COS + 0.04), wingZ * 2, 60, 0);
    case 2: return p(0.1, 0.22, SEG.center / 2 + SEG.wing * COS + 0.04, wingZ * 2, -60, 0);
    default: return p(0.3, 0.17, 0, -0.3, 0, 0);
  }
}

/** Full ad on the centre card: venue -> headline word by word (accent words change colour) -> copy -> CTA. Mounted on arrival. */
function FullCopy({ c, animate }: { c: Campaign; animate: boolean }) {
  const words = c.title.split(' ');
  const delay = 0.45;
  const at = (n: number) => ({ duration: 0.65, delay: delay + n, ease: EASE });
  const wordsDone = 0.25 + words.length * 0.11 + 0.4;
  return (
    <motion.div className="cw-full" initial={{ opacity: animate ? 0 : 1 }} animate={{ opacity: 1, transition: { duration: 0.35 } }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <motion.span className="cx-venue" initial={animate ? { opacity: 0, y: -8, scale: 0.9 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={at(0)}>{c.place}</motion.span>
      <span className="cx-live"><i />LIVE</span>
      <div className="cx-adcopy">
        <b>
          {words.map((w, i) => {
            const accent = c.accentWords.includes(i);
            return (
              <span key={`${w}-${i}`}>
                {i > 0 && ' '}
                <span className="cx-w">
                  <motion.span
                    initial={animate ? { y: '115%', color: '#ffffff' } : false}
                    animate={{ y: '0%', color: accent ? c.accent : '#ffffff', textShadow: accent ? `0 0 26px ${c.accent}66` : '0 2px 20px rgba(0,0,0,.35)' }}
                    transition={{
                      y: at(0.25 + i * 0.11),
                      color: { duration: 0.8, delay: animate ? delay + wordsDone : 0, ease: 'easeOut' },
                      textShadow: { duration: 0.8, delay: animate ? delay + wordsDone : 0, ease: 'easeOut' },
                    }}
                  >
                    {w}
                  </motion.span>
                </span>
              </span>
            );
          })}
        </b>
        <motion.em initial={animate ? { opacity: 0, y: 12 } : false} animate={{ opacity: 1, y: 0 }} transition={at(wordsDone - 0.15)}>{c.sub}</motion.em>
        <motion.span className="cx-cta" initial={animate ? { opacity: 0, scale: 0.7 } : false} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 20, delay: delay + wordsDone + 0.1 }}>
          {c.cta}<ArrowRight size={12} aria-hidden />
        </motion.span>
      </div>
    </motion.div>
  );
}

function Card({ c, slot, W, motionOn }: { c: Campaign; slot: Slot; W: number; motionOn: boolean }) {
  const center = slot === 0;
  const side = slot === -1 || slot === 1;
  return (
    <motion.div
      className={`cw-card ${center ? 'is-center' : ''}`}
      style={{ '--tint': c.tint, zIndex: center ? 3 : side ? 2 : 1 } as MotionStyle}
      initial={false}
      animate={pose(slot, W)}
      transition={motionOn ? { duration: 1.25, ease: EASE, opacity: Math.abs(slot) <= 1 ? { duration: 0.7, delay: 0.3 } : { duration: 0.28 } } : { duration: 0 }}
      role={center ? 'img' : undefined}
      aria-label={center ? `${c.venue} ad: ${c.title} ${c.sub}. ${c.alt}.` : undefined}
      aria-hidden={center ? undefined : true}
    >
      <div className="cw-photo-wrap">
        <picture>
          <source type="image/webp" srcSet={`${c.photo}.webp`} />
          <img className="cx-photo" src={`${c.photo}.jpg`} alt="" width={1280} height={720} decoding="async" draggable={false} />
        </picture>
        <span className="cx-scrim" />
      </div>
      <motion.div className="cw-compact" animate={{ opacity: center ? 0 : 1 }} transition={{ duration: motionOn ? 0.5 : 0 }}>
        <span className="cw-compact-venue">{c.place}</span>
        <b>{c.title}</b>
      </motion.div>
      <AnimatePresence>{center && <FullCopy key="full" c={c} animate={motionOn} />}</AnimatePresence>
      <span className="cx-glare" />
    </motion.div>
  );
}

export function CurvedShowcase({ slide, go, motionOn, tiltY, tiltX, sweepKey }: {
  slide: number;
  go: (i: number) => void;
  motionOn: boolean;
  tiltY?: MotionValue<number>;
  tiltX?: MotionValue<number>;
  /** Changes on every campaign change, replaying the frame light sweep. */
  sweepKey: string | number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = CAMPAIGNS.length;
  const H = W * 0.41;
  const segH = SEG.height * W;
  const segStyle = (w: number, x: number, origin: string, rotateY: number): CSSProperties => ({
    width: w * W, height: segH, left: W / 2 + x * W, top: (H - segH) / 2,
    transformOrigin: origin, transform: `rotateY(${rotateY}deg)`,
  });

  return (
    <div className="cw" ref={ref}>
      <div className="cw-persp" style={{ height: H, perspective: `${Math.round(W * 1.4)}px` }}>
        <motion.div className="cw-wall" style={motionOn && tiltY && tiltX ? { rotateY: tiltY, rotateX: tiltX } : undefined}>
          {W > 0 && (
            <>
              {/* the physical curved panel: left wing, centre, right wing, one continuous frame */}
              <div className="cw-seg cw-seg--l" style={segStyle(SEG.wing, -SEG.center / 2 - SEG.wing, 'right center', WING_DEG)}>
                <i key={`l-${sweepKey}`} className="cw-sweep" />
              </div>
              <div className="cw-seg cw-seg--c" style={segStyle(SEG.center, -SEG.center / 2, 'center', 0)}>
                <i key={`c-${sweepKey}`} className="cw-sweep" />
              </div>
              <div className="cw-seg cw-seg--r" style={segStyle(SEG.wing, SEG.center / 2, 'left center', -WING_DEG)}>
                <i key={`r-${sweepKey}`} className="cw-sweep" />
              </div>
              <div className="cw-cards" style={{ left: W / 2, top: H / 2 }}>
                {CAMPAIGNS.map((c, i) => (
                  <Card key={c.id} c={c} slot={slotOf(i, slide, n)} W={W} motionOn={motionOn} />
                ))}
              </div>
            </>
          )}
        </motion.div>
      </div>
      <button type="button" className="cw-arrow cw-arrow--prev" aria-label="Previous campaign" onClick={() => go((slide - 1 + n) % n)}><ArrowLeft size={16} aria-hidden /></button>
      <button type="button" className="cw-arrow cw-arrow--next" aria-label="Next campaign" onClick={() => go((slide + 1) % n)}><ArrowRight size={16} aria-hidden /></button>
      <span className="cw-neck" aria-hidden="true" />
      <span className="cw-foot" aria-hidden="true" />
      <span className="cw-floor" aria-hidden="true" />
    </div>
  );
}
