import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Check, ChevronDown, FileVideo, MousePointer2, Radio, ShieldCheck, Timer, UserCheck } from 'lucide-react';
import { EASE_OUT, FloatingImage, Parallax, ParallaxScene, SplitHeading, getLenis } from './kit';
import { smoothPath, useInterval, usePrefersReducedMotion, useTween, useVisibilityActive } from './motion';

/* =====================================================================================
 * How it works: a scroll-driven story in three scenes on one "stage" card.
 * Desktop: pinned (sticky) for ~300vh, stepper left / stage right, scenes swap with
 * crossfade + slide + scale while the ad card persists and moves between scenes.
 * Mobile/tablet: stacked steps, each with its own stage playing once in view.
 * Reduced motion: the same stacked layout, every scene shown in its final state.
 * ===================================================================================== */

interface Step { n: string; title: string; text: string }
const STEPS: Step[] = [
  { n: '01', title: 'Register & upload', text: 'Create your account in a minute and drop in a photo or video. We handle the sizing.' },
  { n: '02', title: 'We review it', text: 'A real person checks format, content and schedule, usually within one working day.' },
  { n: '03', title: 'It plays, you track it', text: 'Your ad goes live on the screens you picked, and every play shows up in your portal.' },
];

type StepIdx = 0 | 1 | 2;

/* ---------- small hooks ---------- */
function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setOk(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return ok;
}

/** Steps through `times` (ms from start) while `run`; returns the phase reached. `done` = final phase. */
function usePhases(times: number[], run: boolean, done: boolean, resetKey: unknown = 0) {
  const [phase, setPhase] = useState(done ? times.length : 0);
  useEffect(() => {
    if (done) { setPhase(times.length); return; }
    setPhase(0);
    if (!run) return;
    const ids = times.map((t, i) => window.setTimeout(() => setPhase(i + 1), t));
    return () => ids.forEach(window.clearTimeout);
    // times is a static literal per scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, done, resetKey]);
  return phase;
}

function Typed({ text, start, done, speed = 45 }: { text: string; start: boolean; done: boolean; speed?: number }) {
  const [n, setN] = useState(done ? text.length : 0);
  useEffect(() => {
    if (done) { setN(text.length); return; }
    if (!start) { setN(0); return; }
    let i = 0;
    const id = window.setInterval(() => { i += 1; setN(i); if (i >= text.length) window.clearInterval(id); }, speed);
    return () => window.clearInterval(id);
  }, [start, done, text, speed]);
  return <>{text.slice(0, n)}{start && !done && n < text.length && <i className="hs-caret" />}</>;
}

/* ---------- shared ad card (persists across scenes) ---------- */
const CARD_W = 26; // % of stage width; stage is 4:3 so card height = 26 * 0.625 / 0.75 % of stage height
const CARD_H = (CARD_W * 0.625) / 0.75;
const at = (left: number, top: number, scale = 1, opacity = 1) => ({
  x: `${(left / CARD_W) * 100 - 50}%`,
  y: `${(top / CARD_H) * 100 - 50}%`,
  scale,
  opacity,
});

function AdCard({ step, phase, still }: { step: StepIdx; phase: number; still: boolean }) {
  const pose =
    step === 0 ? (phase >= 2 ? at(77, 47) : at(118, 40, 0.9, 0))
      : step === 1 ? at(32, 48, 1.18)
        : at(17, 30, 0.82);
  return (
    <motion.div
      className="hs-ad"
      initial={false}
      animate={pose}
      transition={still ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 20, mass: 0.9 }}
    >
      <span className="hs-ad-art">
        <span className="hs-ad-sun" />
        <b>Your morning, brewed.</b>
        <small>Bean &amp; Brew Café · Buy 1 get 1</small>
      </span>
      <span className="hs-ad-meta">
        <FileVideo size={12} aria-hidden /> summer-menu.mp4
        {step > 0 && <em>ELB-CAFE-014</em>}
      </span>
    </motion.div>
  );
}

/* ---------- decorative offer cards with a small drawn illustration ---------- */
function OfferArt({ tone }: { tone: 'cafe' | 'gym' }) {
  if (tone === 'cafe') {
    return (
      <svg viewBox="0 0 48 32" aria-hidden>
        <path d="M14 6c0-2 2-2 2-4M20 6c0-2 2-2 2-4M26 6c0-2 2-2 2-4" className="hs-art-steam" />
        <path d="M10 10h22v8a10 10 0 0 1-10 10h-2a10 10 0 0 1-10-10v-8Z" className="hs-art-fill" />
        <path d="M32 12h3a4 4 0 0 1 0 8h-3" className="hs-art-line" />
        <path d="M6 30h30" className="hs-art-line" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 32" aria-hidden>
      <path d="M8 10v12M13 7v18M35 7v18M40 10v12" className="hs-art-line hs-art-thick" />
      <path d="M13 16h22" className="hs-art-line hs-art-thick" />
      <rect x="18" y="13" width="12" height="6" rx="3" className="hs-art-fill" />
    </svg>
  );
}
function OfferThumb({ tone, label }: { tone: 'cafe' | 'gym'; label: string }) {
  return (
    <span className={`hs-thumb hs-thumb-${tone}`}>
      <i><OfferArt tone={tone} /></i>
      <b>{label}</b>
    </span>
  );
}

/* ---------- Scene 1: register & upload ---------- */
const SCREEN_CHOICES = ['Main Street', 'City Mall', 'Ring Road'];
function SceneUpload({ phase, still }: { phase: number; still: boolean }) {
  // chips get picked one by one while the fields type
  const [pickDone, setPickDone] = useState(0);
  useEffect(() => {
    if (still || phase < 1) { setPickDone(still ? 3 : 0); return; }
    const ids = [700, 1100, 1500].map((t, i) => window.setTimeout(() => setPickDone(i + 1), t));
    return () => ids.forEach(window.clearTimeout);
  }, [phase >= 1, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const mb = useTween(phase >= 3 ? 18.4 : 0, phase >= 3, 1400);
  const pct = phase >= 4 ? 100 : phase >= 3 ? Math.round((mb / 18.4) * 100) : 0;
  return (
    <div className="hs-scene">
      <div className="hs-browser">
        <div className="hs-bar"><i /><i /><i /><span>elb.app/register</span></div>
        <div className="hs-form">
          <label>Business name<span className="hs-field"><Typed text="Bean & Brew Café" start={phase >= 1} done={still} /></span></label>
          <label>Email<span className="hs-field"><Typed text="hello@beanbrew.in" start={phase >= 1} done={still} speed={38} /></span></label>
          <span className="hs-chooser">
            <span className="hs-chooser-label">Choose screens</span>
            <span className="hs-chips">
              {SCREEN_CHOICES.map((c, i) => (
                <span key={c} className={`hs-pick ${still || (phase >= 1 && pickDone > i) ? 'is-on' : ''}`}>
                  {(still || (phase >= 1 && pickDone > i)) && <Check size={10} strokeWidth={3} aria-hidden />}{c}
                </span>
              ))}
            </span>
          </span>
          <span className={`hs-submit ${phase >= 2 ? 'is-done' : ''}`}>{phase >= 2 ? <><Check size={13} aria-hidden /> Account created</> : 'Create account'}</span>
        </div>
      </div>
      <div className={`hs-drop ${phase >= 2 ? 'is-active' : ''}`}>
        <span className="hs-drop-label lp-mono">Drop your ad here</span>
        <div className="hs-progress">
          <svg viewBox="0 0 36 36" aria-hidden>
            <circle cx="18" cy="18" r="15" className="hs-ring-track" />
            <circle cx="18" cy="18" r="15" className="hs-ring" pathLength={100} style={{ strokeDashoffset: 100 - pct }} />
          </svg>
          <span className="lp-mono">{phase >= 4 ? '18.4 / 18.4 MB' : `${mb.toFixed(1)} / 18.4 MB`}</span>
        </div>
        <AnimatePresence>
          {phase >= 4 && (
            <motion.span
              className="hs-check"
              initial={still ? false : { scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            >
              <Check size={18} strokeWidth={3} aria-hidden />
              {!still && Array.from({ length: 10 }, (_, i) => <i key={i} className="hs-confetti" style={{ ['--a' as string]: `${i * 36}deg`, ['--c' as string]: i % 3 }} />)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Scene 2: review ---------- */
const CHECKS = ['Format 1920×1080', 'Content guidelines', 'Schedule confirmed'];
function SceneReview({ phase, still }: { phase: number; still: boolean }) {
  const ticked = Math.max(0, Math.min(3, phase - 1));
  return (
    <div className="hs-scene">
      <div className="hs-review">
        <div className="hs-review-head"><UserCheck size={15} aria-hidden /> <b>Reviewer</b><span className="lp-mono">Priya · ELB team</span></div>
        <ul>
          {CHECKS.map((c, i) => (
            <li key={c} className={i < ticked ? 'is-on' : ''}>
              <span className="hs-box">{i < ticked && <Check size={12} strokeWidth={3} aria-hidden />}</span>{c}
            </li>
          ))}
        </ul>
        {!still && (
          <motion.span
            className="hs-pointer"
            animate={{ x: phase >= 1 ? 6 : 40, y: [-10, 18, 52, 86, 120][Math.min(4, phase)] }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          >
            <MousePointer2 size={18} aria-hidden />
          </motion.span>
        )}
      </div>
      <AnimatePresence>
        {phase >= 4 && (
          <motion.span
            className="hs-stamp"
            initial={still ? false : { scale: 2.6, opacity: 0, rotate: -4 }}
            animate={{ scale: 1, opacity: 1, rotate: -12 }}
            transition={{ type: 'spring', stiffness: 600, damping: 22 }}
          >
            Approved
          </motion.span>
        )}
      </AnimatePresence>
      <span className="hs-refcode lp-mono">{phase >= 5 ? <Typed text="REF · ELB-CAFE-014" start done={still} /> : null}</span>
      <FloatingImage className="hs-chip hs-chip-a" variant={1} duration={16}><ShieldCheck size={13} /> Reviewed by a person</FloatingImage>
      <FloatingImage className="hs-chip hs-chip-b" variant={2} duration={19} delay={5}><Timer size={13} /> Under 24h</FloatingImage>
    </div>
  );
}

/* ---------- Scene 3: play & track ---------- */
const SCREENS = [
  { id: 'billboard', x: 23, y: 65, w: 24, label: 'Billboard', ad: 'Brewed.', tone: 'cafe' },
  { id: 'cafe', x: 51, y: 61, w: 20, label: 'Café wall', ad: 'Fresh cuts', tone: 'salon' },
  { id: 'kiosk', x: 78, y: 65, w: 9, label: 'Mall kiosk', ad: 'Week free', tone: 'gym' },
] as const;
/** Screen glass height as a % of the stage height (stage is 4:3). */
const glassH = (s: (typeof SCREENS)[number]) => (s.id === 'kiosk' ? (s.w * 16) / 9 : (s.w * 10) / 16) / 0.75;
const FEED = ['Play logged · Screen 3', 'Play logged · Screen 7', 'Play logged · Screen 1'];

function ScenePlay({ phase, still, live }: { phase: number; still: boolean; live: boolean }) {
  const target = phase >= 4 ? 4128 : 0;
  const count = useTween(target, phase >= 4, 1500);
  const [extra, setExtra] = useState(0);
  const [spark, setSpark] = useState([12, 18, 15, 22, 20, 27, 25, 31, 34]);
  useInterval(() => {
    setExtra((e) => e + 1 + Math.round(Math.random() * 2));
    setSpark((s) => [...s.slice(1), Math.max(10, Math.min(40, s[s.length - 1] + Math.round((Math.random() - 0.4) * 8)))]);
  }, 1600, live && phase >= 5);
  const pts = spark.map((v, i) => [i * 12, 40 - v] as [number, number]);
  // signals leave the right edge of the approved ad card (pose at(17, 30, 0.82))
  const src: [number, number] = [(17 + (CARD_W * 0.82) / 2) * 4, 30 * 3];
  return (
    <div className="hs-scene">
      <svg className="hs-street" viewBox="0 0 400 300" aria-hidden>
        {SCREENS.map((s, i) => {
          const end: [number, number] = [s.x * 4, (s.y - glassH(s) / 2 - 1) * 3];
          const d = `M${src[0]} ${src[1]} C ${src[0] + 40} ${src[1]}, ${end[0]} ${end[1] - 70}, ${end[0]} ${end[1]}`;
          return (
            <g key={s.id} className={`hs-signal ${phase >= i + 1 ? 'is-on' : ''}`}>
              <path d={d} pathLength={1} className="hs-signal-base" />
              <path d={d} className="hs-signal-flow" />
              {!still && phase >= i + 1 && (
                <circle r="2.6" className="hs-signal-dot"><animateMotion dur={`${2 + i * 0.4}s`} repeatCount="indefinite" path={d} /></circle>
              )}
            </g>
          );
        })}
      </svg>
      {SCREENS.map((s, i) => (
        <span
          key={s.id}
          className={`hs-screen hs-screen-${s.id} hs-tone-${s.tone} ${phase >= i + 1 ? 'is-on' : ''}`}
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%` }}
        >
          <span className="hs-screen-glass"><span className="hs-screen-ad"><b>{s.ad}</b></span><i className="hs-screen-flash" /></span>
          <span className="hs-screen-label lp-mono">{s.label}</span>
        </span>
      ))}
      <motion.div
        className="hs-dash"
        initial={still ? false : { opacity: 0, y: 16 }}
        animate={phase >= 4 ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        <span className="hs-dash-top lp-mono"><Radio size={12} aria-hidden /> Plays today</span>
        <strong className="lp-num" aria-live="polite">{Math.round(still ? 4128 : count + extra).toLocaleString('en-IN')}</strong>
        <svg viewBox="0 0 96 40" className="hs-dash-spark" aria-hidden><path d={smoothPath(pts)} /></svg>
        <ul>
          {FEED.map((f, i) => (
            <motion.li
              key={f}
              initial={still ? false : { opacity: 0, x: 18 }}
              animate={phase >= 5 + (i > 0 ? 1 : 0) ? { opacity: 1, x: 0 } : { opacity: 0, x: 18 }}
              transition={{ duration: 0.4, delay: i * 0.25, ease: EASE_OUT }}
            >
              <span className="lp-live-dot" aria-hidden />{f}
            </motion.li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}

/* ---------- the stage ---------- */
const TIMES: Record<StepIdx, number[]> = {
  0: [250, 1900, 2500, 4100],
  1: [300, 900, 1500, 2100, 2700],
  2: [250, 550, 850, 1150, 1500, 1850],
};

function Stage({ step, run, still, className = '' }: { step: StepIdx; run: boolean; still: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const live = useVisibilityActive(ref);
  const phase = usePhases(TIMES[step], run && live, still, step);
  const shake = step === 1 && phase === 4 && !still;
  return (
    <ParallaxScene target={ref} active={live && !still}>
      <motion.div
        ref={ref}
        className={`hs-stage ${!live || still ? 'is-paused' : ''} ${className}`}
        animate={shake ? { x: [0, -7, 6, -4, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        aria-hidden="true"
      >
        <Parallax depth={6} speed={0} className="hs-layer hs-bg"><span className="hs-orb hs-orb-a" /><span className="hs-orb hs-orb-b" /></Parallax>
        <Parallax depth={10} speed={0} className="hs-layer hs-grid" />
        <Parallax depth={16} speed={0} className="hs-layer hs-mid">
          <FloatingImage className="hs-float hs-float-2" variant={2} duration={21} delay={6}><OfferThumb tone="cafe" label="−20% lattes" /></FloatingImage>
          <FloatingImage className="hs-float hs-float-3" variant={3} duration={15} delay={3}><OfferThumb tone="gym" label="Week free" /></FloatingImage>
        </Parallax>
        <div className="hs-content">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={step}
              className="hs-scene-wrap"
              initial={still ? false : { opacity: 0, x: 40, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={still ? undefined : { opacity: 0, x: -40, scale: 0.97 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
            >
              {step === 0 && <SceneUpload phase={phase} still={still} />}
              {step === 1 && <SceneReview phase={phase} still={still} />}
              {step === 2 && <ScenePlay phase={phase} still={still} live={live} />}
            </motion.div>
          </AnimatePresence>
          <AdCard step={step} phase={phase} still={still} />
        </div>
        <Parallax depth={24} speed={0} className="hs-layer hs-front">
          <i className="hs-spark hs-spark-1" /><i className="hs-spark hs-spark-2" /><i className="hs-spark hs-spark-3" />
        </Parallax>
        <span className="hs-step-tag lp-mono">{STEPS[step].n} / 03 · {STEPS[step].title}</span>
      </motion.div>
    </ParallaxScene>
  );
}

function Ticker() {
  const words = ['Upload', 'Review', 'Live', 'Report'];
  const row = (k: number) => (
    <span key={k} className="hs-ticker-row">
      {[...words, ...words].map((w, i) => <span key={i}>{w}<b aria-hidden>→</b></span>)}
    </span>
  );
  return <div className="hs-ticker lp-mono" aria-hidden="true"><div className="hs-ticker-track">{row(0)}{row(1)}</div></div>;
}

/* ---------- desktop pinned layout ---------- */
function Pinned() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<StepIdx>(0);
  const [progress, setProgress] = useState(0);
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    setProgress(v);
    setStep(Math.min(2, Math.floor(v * 3)) as StepIdx);
  });
  const jump = (i: number) => {
    const el = trackRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const y = top + (el.offsetHeight - window.innerHeight) * ((i + 0.35) / 3);
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 1.2 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  };
  return (
    <div ref={trackRef} className="hs-track">
      <div className="hs-sticky">
        <div className="lp-container hs-layout">
          <ol className="hs-stepper">
            {STEPS.map((s, i) => {
              const local = Math.max(0, Math.min(1, progress * 3 - i));
              return (
                <li key={s.n} className={i === step ? 'is-active' : i < step ? 'is-done' : ''}>
                  <button type="button" onClick={() => jump(i)} aria-current={i === step ? 'step' : undefined}>
                    <span className="hs-num lp-mono">{s.n}</span>
                    <span className="hs-copy">
                      <span className="hs-title">{s.title}</span>
                      <span className="hs-text">{s.text}</span>
                      <span className="hs-meter" aria-hidden><i style={{ transform: `scaleX(${i < step ? 1 : i === step ? Math.max(0.03, local) : 0})` }} /></span>
                    </span>
                  </button>
                  {i < 2 && (
                    <span className="hs-connector" aria-hidden>
                      <i style={{ transform: `scaleY(${i < step ? 1 : i === step ? local : 0})` }} />
                      <ChevronDown size={14} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="hs-stage-col">
            <Stage step={step} run still={false} />
            <Ticker />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- stacked layout (mobile/tablet, reduced motion) ---------- */
function StackedStep({ s, i, still }: { s: Step; i: StepIdx; still: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(still);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return (
    <li className="hs-stack-step">
      <div className="hs-stack-head">
        <span className="hs-num lp-mono">{s.n}</span>
        <div><h3>{s.title}</h3><p>{s.text}</p></div>
      </div>
      <div ref={ref}><Stage step={i} run={seen} still={still} /></div>
      {i < 2 && <span className="hs-stack-link" aria-hidden><ChevronDown size={16} /></span>}
    </li>
  );
}

const HOW_SHAPES = [
  { k: 'ring', side: 'l', top: '16%' }, { k: 'plus', side: 'l', top: '48%' }, { k: 'square', side: 'l', top: '78%' },
  { k: 'square', side: 'r', top: '22%' }, { k: 'ring', side: 'r', top: '56%' }, { k: 'plus', side: 'r', top: '84%' },
] as const;

function HowShape({ k }: { k: (typeof HOW_SHAPES)[number]['k'] }) {
  if (k === 'ring') return <svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" /></svg>;
  if (k === 'plus') return <svg viewBox="0 0 32 32"><path d="M16 5v22M5 16h22" /></svg>;
  return <svg viewBox="0 0 32 32"><rect x="5" y="5" width="22" height="22" rx="7" /></svg>;
}

/**
 * Soft animated backdrop for How it works: shifting lavender → sky → mint gradient, three
 * drifting colour blobs, a masked dot grid, slow diagonal light beams, outline shapes kept to
 * the outer margins, and wavy dividers into the neighbouring sections. The moving layer is
 * sticky, so it stays in view through the pinned scroll. Transform/opacity only; paused
 * off-screen and static under reduced motion.
 */
function HowBackground() {
  return (
    <div className="hsb" aria-hidden="true">
      <div className="hsb-stick">
        <span className="hsb-base" />
        <span className="hsb-blob hsb-blob-a" />
        <span className="hsb-blob hsb-blob-b" />
        <span className="hsb-blob hsb-blob-c" />
        <span className="hsb-dots" />
        <span className="hsb-beam hsb-beam-a" />
        <span className="hsb-beam hsb-beam-b" />
        <span className="hsb-beam hsb-beam-c" />
        {HOW_SHAPES.map((s, i) => (
          <span key={i} className={`hsb-shape hsb-shape-${s.side} hsb-shape-${i}`} style={{ top: s.top }}>
            <HowShape k={s.k} />
          </span>
        ))}
      </div>
      <svg className="hsb-wave hsb-wave-top" viewBox="0 0 1440 56" preserveAspectRatio="none">
        <path d="M0 0H1440V22C1320 44 1200 52 1060 40C900 26 760 6 600 14C440 22 320 50 180 46C100 44 40 34 0 24Z" />
      </svg>
      <svg className="hsb-wave hsb-wave-bottom" viewBox="0 0 1440 56" preserveAspectRatio="none">
        <path d="M0 56H1440V30C1340 12 1220 4 1080 14C920 26 780 50 620 46C460 42 330 16 190 12C110 10 50 18 0 28Z" />
      </svg>
    </div>
  );
}

export function HowItWorks() {
  const desktop = useIsDesktop();
  const reduced = usePrefersReducedMotion();
  const pinned = desktop && !reduced;
  const secRef = useRef<HTMLElement>(null);
  const live = useVisibilityActive(secRef);
  return (
    <section
      ref={secRef}
      className={`lp-section lp-how hs ${pinned ? 'is-pinned' : ''} ${!live || reduced ? 'is-bg-paused' : ''}`}
      id="how"
      aria-labelledby="how-title"
    >
      <HowBackground />
      <div className="lp-container">
        <header className="lp-head hs-head">
          <p className="lp-eyebrow">How it works</p>
          <SplitHeading id="how-title" className="lp-h2" text="From upload to *on air* in three steps" />
          <p className="lp-lead">No agencies and no paperwork. You stay in control of what plays, where and when.</p>
        </header>
      </div>
      {pinned ? (
        <Pinned />
      ) : (
        <div className="lp-container">
          <ol className="hs-stack">
            {STEPS.map((s, i) => <StackedStep key={s.n} s={s} i={i as StepIdx} still={reduced} />)}
          </ol>
        </div>
      )}
    </section>
  );
}

