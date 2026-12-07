import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight, FileVideo, ShieldCheck, Upload } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { SectionHead } from './SectionHead';
import {
  smoothPath,
  useDesktopPointer,
  useInView,
  useInterval,
  usePrefersReducedMotion,
  useTween,
  useVisibilityActive,
} from './motion';

const STEPS = [
  {
    n: '01',
    icon: Upload,
    title: 'Register & upload',
    text: 'Create your account, add a photo or video, and choose the screens, dates and hours.',
  },
  {
    n: '02',
    icon: ShieldCheck,
    title: 'We review it',
    text: 'A person on our team checks every ad so it looks right on the big screen before it goes live.',
  },
  {
    n: '03',
    icon: BarChart3,
    title: 'It plays, you track it',
    text: 'Your ad runs in rotation and every play is logged by day, screen and location.',
  },
];

const CHECKS = ['Format 1920×1080', 'Content guidelines', 'Schedule confirmed'];
const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const INITIAL_SPARK = [28, 36, 32, 44, 41, 53, 49, 62, 58, 68];

/* ---------- Step 1: Register & upload mini-UI ---------- */
function UploadUi({ seen, active, reduced }: { seen: boolean; active: boolean; reduced: boolean }) {
  const [cycle, setCycle] = useState(0);
  const [pct, setPct] = useState(() => (reduced ? 100 : 0));
  const [checked, setChecked] = useState(() => reduced);
  const [chipKey, setChipKey] = useState(0);

  useInterval(() => {
    setCycle((c) => c + 1);
  }, 8000, seen && active && !reduced);

  useEffect(() => {
    if (reduced) {
      setPct(100);
      setChecked(true);
      return;
    }
    if (!seen) return;

    setPct(0);
    setChecked(false);
    setChipKey((k) => k + 1);

    let raf = 0;
    const startDelay = 280;
    const duration = 2400;
    const t0 = performance.now() + startDelay;

    const tick = (now: number) => {
      if (now < t0) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 2.2);
      setPct(Math.round(eased * 100));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setChecked(true);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, cycle, reduced]);

  const mbShown = ((pct / 100) * 12.4).toFixed(1);
  const secShown = Math.round((pct / 100) * 15);
  const timeStr = `0:${String(secShown).padStart(2, '0')}`;

  return (
    <div className="hw-ui hw-upload lp-spot" aria-hidden="true">
      <div className="hw-drop">
        <svg className="hw-drop-dash" viewBox="0 0 320 64" preserveAspectRatio="none">
          <rect
            x="1"
            y="1"
            width="318"
            height="62"
            rx="11"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
        </svg>
        <Upload size={17} />
        <span>Drop photo or video</span>
      </div>

      <motion.div
        key={chipKey}
        className="hw-file"
        initial={reduced ? false : { opacity: 0, y: -10 }}
        animate={seen ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
        transition={reduced ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT }}
      >
        <span className="hw-file-icon"><FileVideo size={15} /></span>
        <div className="hw-file-body">
          <div className="hw-file-meta">
            <b>summer-menu.mp4</b>
            <small>{mbShown} MB · {timeStr}</small>
          </div>
          <div className="hw-file-progress-row">
            <span className="hw-file-bar">
              <span style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }} />
            </span>
            <span className="hw-file-pct">{pct}%</span>
            <motion.span
              className={`hw-file-done ${checked ? 'is-done' : ''}`}
              initial={false}
              animate={checked ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18 }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7" />
              </svg>
            </motion.span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ---------- Step 2: We review it mini-UI ---------- */
function ApprovalUi({ seen, active, reduced }: { seen: boolean; active: boolean; reduced: boolean }) {
  const [cycle, setCycle] = useState(0);
  const [step, setStep] = useState(() => (reduced ? 4 : 0));

  useInterval(() => {
    setCycle((c) => c + 1);
  }, 9000, seen && active && !reduced);

  useEffect(() => {
    if (reduced) {
      setStep(4);
      return;
    }
    if (!seen) return;

    setStep(0);
    const timers = [
      window.setTimeout(() => setStep(1), 160),
      window.setTimeout(() => setStep(2), 560),
      window.setTimeout(() => setStep(3), 960),
      window.setTimeout(() => setStep(4), 1440),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [seen, cycle, reduced]);

  return (
    <ul className="hw-ui hw-checks lp-spot" aria-hidden="true">
      {CHECKS.map((c, i) => {
        const done = step >= i + 1;
        return (
          <motion.li
            key={c}
            className={`hw-check-row ${done ? 'is-checked' : ''}`}
            initial={false}
            animate={done ? { opacity: 1, x: 0 } : { opacity: 0.35, x: -8 }}
            transition={reduced ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT }}
          >
            <motion.span
              className="hw-tick"
              initial={false}
              animate={done ? { scale: [0.85, 1.12, 1] } : { scale: 1 }}
              transition={reduced ? { duration: 0 } : { duration: 0.32, ease: EASE_OUT }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <motion.path
                  d="M5 12.5l4.2 4.2L19 7"
                  pathLength={1}
                  strokeDasharray="1"
                  initial={false}
                  animate={{ strokeDashoffset: done ? 0 : 1 }}
                  transition={reduced ? { duration: 0 } : { duration: 0.28, delay: 0.06, ease: EASE_OUT }}
                />
              </svg>
            </motion.span>
            <span className="hw-check-label">{c}</span>
          </motion.li>
        );
      })}
      <motion.li
        className={`hw-approved ${step >= 4 ? 'is-live' : ''}`}
        initial={false}
        animate={step >= 4 ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.88 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 22 }}
      >
        <span className="lp-live-dot" />
        <span>APPROVED · ELB-CAFE-014</span>
        {step >= 4 && !reduced && (
          <span key={cycle} className="hw-confetti">
            <i /><i /><i /><i /><i /><i />
          </span>
        )}
      </motion.li>
    </ul>
  );
}

/* ---------- Step 3: It plays, you track it mini-UI ---------- */
function CounterUi({ seen, active, reduced }: { seen: boolean; active: boolean; reduced: boolean }) {
  const baseCount = useTween(1284, seen, 1100);
  const [extra, setExtra] = useState(0);
  const [flash, setFlash] = useState(false);
  const [spark, setSpark] = useState<number[]>(INITIAL_SPARK);

  useInterval(() => {
    setExtra((e) => e + 1);
    setFlash(true);
    setSpark((prev) => {
      const last = prev[prev.length - 1];
      const next = Math.max(24, Math.min(82, last + Math.round((Math.random() - 0.35) * 16)));
      return [...prev.slice(1), next];
    });
    window.setTimeout(() => setFlash(false), 550);
  }, 2400, seen && active && !reduced);

  const count = Math.round(baseCount) + extra;
  const w = 112;
  const h = 34;
  const min = Math.min(...spark);
  const max = Math.max(...spark);
  const pts = spark.map(
    (v, i) => [(i / (spark.length - 1)) * (w - 6) + 3, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)] as [number, number],
  );
  const lastPt = pts[pts.length - 1];
  const d = smoothPath(pts);

  return (
    <div className="hw-ui hw-counter lp-spot" aria-hidden="true">
      <div className="hw-counter-head">
        <span className="hw-counter-top">
          <span className="lp-live-dot" />
          <span>On air · Screen 3</span>
        </span>
        <span className="hw-eq">
          <i /><i /><i />
        </span>
      </div>

      <div className="hw-counter-main">
        <div className={`hw-num-wrap ${flash ? 'is-flash' : ''}`}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.strong
              key={extra}
              className="hw-num"
              initial={reduced ? false : { y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduced ? undefined : { y: -12, opacity: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.24, ease: EASE_OUT }}
            >
              {count.toLocaleString('en-IN')}
            </motion.strong>
          </AnimatePresence>
        </div>

        <svg className="hw-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          <defs>
            <linearGradient id="hw-spark-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#6EE7B7" stopOpacity="1" />
            </linearGradient>
          </defs>
          <motion.path
            d={d}
            pathLength={1}
            strokeDasharray="1"
            stroke="url(#hw-spark-grad)"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            initial={reduced ? false : { strokeDashoffset: 1 }}
            animate={{ strokeDashoffset: 0 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
          />
          <circle cx={lastPt[0]} cy={lastPt[1]} r="2.8" fill="#6EE7B7" />
        </svg>
      </div>

      <small className="hw-counter-cap">plays logged this week</small>
    </div>
  );
}

type ConnectorCoords = {
  top: number;
  segA: { left: number; width: number };
  segB: { left: number; width: number };
  rail: { left: number; width: number };
};

/** Three-step timeline: equal-height mini UIs, scroll-triggered once, reduced-motion safe. */
export function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [listRef, seen] = useInView<HTMLOListElement>(0.15);
  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();
  const visibleActive = useVisibilityActive(sectionRef);
  const active = visibleActive && !reduced;
  const [armed, setArmed] = useState(false);
  const [coords, setCoords] = useState<ConnectorCoords | null>(null);

  const measureConnectors = useCallback(() => {
    const wrap = timelineRef.current;
    const n0 = nodeRefs.current[0];
    const n1 = nodeRefs.current[1];
    const n2 = nodeRefs.current[2];
    if (!wrap || !n0 || !n1 || !n2) return;

    const wRect = wrap.getBoundingClientRect();
    const r0 = n0.getBoundingClientRect();
    const r1 = n1.getBoundingClientRect();
    const r2 = n2.getBoundingClientRect();

    const cx0 = r0.left + r0.width / 2 - wRect.left;
    const cx1 = r1.left + r1.width / 2 - wRect.left;
    const cx2 = r2.left + r2.width / 2 - wRect.left;
    const top = r0.top + r0.height / 2 - wRect.top;

    // Desktop 3-column check (nodes sit on same horizontal row)
    if (Math.abs(r1.top - r0.top) > 12 || cx2 - cx0 < 40) return;

    setCoords({
      top,
      segA: { left: cx0 + 28, width: Math.max(0, cx1 - 28 - (cx0 + 28)) },
      segB: { left: cx1 + 28, width: Math.max(0, cx2 - 28 - (cx1 + 28)) },
      rail: { left: cx0, width: Math.max(0, cx2 - cx0) },
    });
  }, []);

  useLayoutEffect(() => {
    measureConnectors();
    const wrap = timelineRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && wrap ? new ResizeObserver(measureConnectors) : null;
    if (ro && wrap) ro.observe(wrap);
    window.addEventListener('resize', measureConnectors);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureConnectors);
    };
  }, [measureConnectors, seen]);

  // Only arm the pre-draw state when section begins below the viewport; fallback remains drawn
  useEffect(() => {
    if (reduced || typeof IntersectionObserver === 'undefined') return;
    const el = listRef.current;
    if (!el) return;
    if (el.getBoundingClientRect().top > window.innerHeight * 0.95) {
      setArmed(true);
    }
  }, [reduced, listRef]);

  const drawn = seen || reduced || !armed;

  return (
    <MotionConfig reducedMotion="user">
      <section
        ref={sectionRef}
        className={`lp-section lp-how ${!active ? 'is-paused' : ''}`}
        id="how"
        aria-labelledby="how-title"
      >
        <div className="lp-container">
          <SectionHead
            id="how-title"
            eyebrow="How it works"
            title={<>From upload to <em>on air</em> in three steps</>}
            intro="No agencies and no paperwork. You stay in control of what plays, where and when."
          />

          <div ref={timelineRef} className="hw-timeline">
            {/* Two explicit desktop connector segments + traveling dot rendered by parent */}
            <div className="hw-connectors" aria-hidden="true">
              {/* Segment A: Node 1 right edge -> Node 2 left edge */}
              <div
                className="hw-seg hw-seg-a"
                style={coords ? { top: coords.top, left: coords.segA.left, width: coords.segA.width } : undefined}
              >
                <div className={`hw-seg-line hw-seg-line-a ${drawn ? 'is-drawn' : 'is-armed'}`} />
                <motion.span
                  className="hw-arrow hw-arrow-1"
                  initial={reduced ? false : { scale: 0.6, opacity: 0 }}
                  animate={drawn ? { scale: 1, opacity: 1 } : { scale: 0.6, opacity: 0 }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 22, delay: seen ? 0.9 : 0 }}
                >
                  <span className="hw-arrow-nudge">
                    <ChevronRight size={16} strokeWidth={2.2} />
                  </span>
                </motion.span>
              </div>

              {/* Segment B: Node 2 right edge -> Node 3 left edge */}
              <div
                className="hw-seg hw-seg-b"
                style={coords ? { top: coords.top, left: coords.segB.left, width: coords.segB.width } : undefined}
              >
                <div className={`hw-seg-line hw-seg-line-b ${drawn ? 'is-drawn' : 'is-armed'}`} />
                <motion.span
                  className="hw-arrow hw-arrow-2"
                  initial={reduced ? false : { scale: 0.6, opacity: 0 }}
                  animate={drawn ? { scale: 1, opacity: 1 } : { scale: 0.6, opacity: 0 }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 22, delay: seen ? 1.8 : 0 }}
                >
                  <span className="hw-arrow-nudge">
                    <ChevronRight size={16} strokeWidth={2.2} />
                  </span>
                </motion.span>
              </div>

              {/* Traveling dot gliding the full path from Node 1 center to Node 3 center */}
              {active && drawn && (
                <div
                  className="hw-travel-rail"
                  style={coords ? { top: coords.top, left: coords.rail.left, width: coords.rail.width } : undefined}
                >
                  <div className="hw-travel-mover">
                    <span className="hw-travel-dot" />
                  </div>
                </div>
              )}
            </div>

            <ol ref={listRef} className={`hw-line ${seen || reduced ? 'is-in' : ''} ${desktopPointer ? 'has-hover' : ''}`}>
              {STEPS.map((s, i) => (
                <li key={s.n} className="hw-step" style={{ ['--i' as string]: i }}>
                  {i < STEPS.length - 1 && (
                    <div className="hw-v-connector" aria-hidden="true">
                      <span className="hw-v-arrow">
                        <ChevronDown size={16} strokeWidth={2.2} />
                      </span>
                    </div>
                  )}

                  <div className="hw-node-row">
                    <motion.span
                      ref={(el) => { nodeRefs.current[i] = el; }}
                      className="hw-node"
                      aria-hidden="true"
                      initial={reduced ? false : { scale: 0.6, opacity: 0.45 }}
                      animate={seen || reduced ? { scale: 1, opacity: 1 } : { scale: 0.6, opacity: 0.45 }}
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 360, damping: 20, delay: i * 0.42 }
                      }
                    >
                      <s.icon size={18} strokeWidth={1.8} />
                      {seen && !reduced && (
                        <span className="hw-node-ring" style={{ animationDelay: `${i * 420 + 160}ms` }} />
                      )}
                    </motion.span>
                    <motion.span
                      className="hw-n"
                      aria-hidden="true"
                      initial={reduced ? false : { opacity: 0, y: 16 }}
                      animate={seen || reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
                      transition={reduced ? { duration: 0 } : { duration: 0.35, delay: i * 0.1, ease: EASE_OUT }}
                    >
                      {s.n}
                    </motion.span>
                  </div>

                  <motion.div
                    className="hw-copy"
                    initial={reduced ? false : { opacity: 0, y: 16 }}
                    animate={seen ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.35, delay: 0.1 + i * 0.08, ease: EASE_OUT }}
                  >
                    <h3><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
                    <p>{s.text}</p>
                  </motion.div>

                  {i === 0 && <UploadUi seen={seen} active={active} reduced={reduced} />}
                  {i === 1 && <ApprovalUi seen={seen} active={active} reduced={reduced} />}
                  {i === 2 && <CounterUi seen={seen} active={active} reduced={reduced} />}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
