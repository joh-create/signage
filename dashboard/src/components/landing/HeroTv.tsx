import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { ChevronLeft, ChevronRight, Radio, TrendingUp, Users, Wifi } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { TV_ADS } from './data';
import {
  CountUp,
  smoothPath,
  useDesktopPointer,
  useInterval,
  usePrefersReducedMotion,
  useVisibilityActive,
} from './motion';

const HeroTvSceneArt = lazy(() => import('./HeroTvScenes'));

const SLIDE_MS = 5000;
const INITIAL_SPARK = [120, 180, 160, 240, 220, 310, 290, 360, 342, 410];
const TOAST_ITEMS = [
  { text: 'New play · Screen 7', tone: 'emerald' },
  { text: 'Ad approved · ELB-GYM-021', tone: 'violet' },
  { text: 'Screen 5 online', tone: 'emerald' },
] as const;

type TransitionKind = 'slide' | 'circle' | 'glitch';
const TRANSITIONS: TransitionKind[] = ['slide', 'circle', 'glitch'];

/** Crisp 7x7 decorative QR pattern (pure SVG, zero network/heavy computation). */
function MiniQrGraphic() {
  const cells = [
    [1, 1, 1, 0, 1, 1, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 1, 1, 0, 1, 1, 1],
    [0, 1, 0, 1, 0, 1, 0],
    [1, 1, 1, 1, 0, 1, 1],
    [1, 0, 1, 0, 1, 0, 1],
    [1, 1, 1, 0, 1, 1, 1],
  ];
  return (
    <svg className="tv-qr-svg" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
      {cells.flatMap((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c * 4} y={r * 4} width="3.2" height="3.2" rx="0.6" fill="currentColor" /> : null,
        ),
      )}
    </svg>
  );
}

/** Live-updating sparkline that keeps drawing new points smoothly. */
function LiveSparkline({
  data,
  width = 136,
  height = 34,
  reduced,
}: {
  data: number[];
  width?: number;
  height?: number;
  reduced: boolean;
}) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map(
    (v, i) =>
      [
        (i / (data.length - 1)) * width,
        height - 4 - ((v - min) / (max - min || 1)) * (height - 8),
      ] as [number, number],
  );
  const last = pts[pts.length - 1];
  const d = smoothPath(pts);

  return (
    <svg className="lp-spark is-drawn tv-live-spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <defs>
        <linearGradient id="tv-spark-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#6EE7B7" stopOpacity="1" />
        </linearGradient>
      </defs>
      <motion.path
        d={d}
        pathLength={1}
        strokeDasharray="1"
        stroke="url(#tv-spark-grad)"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 0.35 }}
        animate={{ strokeDashoffset: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      />
      <circle cx={last[0]} cy={last[1]} r="3" fill="#6EE7B7" className="tv-spark-dot" />
    </svg>
  );
}

/** Typed mono ref code (e.g. ELB-SALN-007) that re-types when the active ad changes. */
function TypedRefCode({ code, reduced }: { code: string; reduced: boolean }) {
  const [shown, setShown] = useState(code);

  useEffect(() => {
    if (reduced) {
      setShown(code);
      return;
    }
    let idx = 0;
    setShown('');
    const id = window.setInterval(() => {
      idx += 1;
      setShown(code.slice(0, idx));
      if (idx >= code.length) window.clearInterval(id);
    }, 24);
    return () => window.clearInterval(id);
  }, [code, reduced]);

  return (
    <span className="tv-ref" aria-hidden="true">
      {shown}
      {!reduced && shown.length < code.length && <span className="tv-ref-caret" />}
    </span>
  );
}

/** Morphing Pause/Play glyph inside the 44px toggle button. */
function PausePlayMorph({ playing }: { playing: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="tv-morph-svg">
      <motion.path
        initial={false}
        animate={
          playing
            ? { d: 'M6 4h4v16H6z', opacity: 1 }
            : { d: 'M7 4l12 8-12 8z', opacity: 1 }
        }
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        initial={false}
        animate={
          playing
            ? { d: 'M14 4h4v16h-4z', opacity: 1, scaleX: 1 }
            : { d: 'M15 12h0v0h0z', opacity: 0, scaleX: 0 }
        }
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

/**
 * Premium interactive digital-signage TV mockup with 4 rich rotating ads,
 * 3D tilt & specular glare (desktop), CRT power-on boot, live cards, and accessible controls.
 */
export function HeroTv() {
  const stageRef = useRef<HTMLDivElement>(null);
  const swipeStartX = useRef<number | null>(null);
  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();
  const visibleActive = useVisibilityActive(stageRef);

  const [slide, setSlide] = useState(0);
  const [stepCount, setStepCount] = useState(0);
  const [playing, setPlaying] = useState(() => !reduced);
  const [held, setHeld] = useState(false);

  // Live telemetry states for cards & screen chrome
  const [plays, setPlays] = useState(18402);
  const [playFlash, setPlayFlash] = useState(false);
  const [todayTotal, setTodayTotal] = useState(4128);
  const [sparkData, setSparkData] = useState<number[]>(INITIAL_SPARK);
  const [audience, setAudience] = useState(1240);
  const [approvedBurst, setApprovedBurst] = useState(0);
  const [toastIdx, setToastIdx] = useState<number | null>(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  );

  // Sync playing default if OS reduced motion flips
  useEffect(() => {
    if (reduced) setPlaying(false);
  }, [reduced]);

  const running = playing && !held && visibleActive && !reduced;

  const go = useCallback((nextIdx: number) => {
    setSlide((prev) => {
      const target = (nextIdx + TV_ADS.length) % TV_ADS.length;
      if (target !== prev) setStepCount((c) => c + 1);
      return target;
    });
  }, []);

  // Auto-advance every 5s when running
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => {
      go(slide + 1);
    }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [running, slide, go]);

  // Live clock tick
  useInterval(() => {
    setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, 15000, visibleActive);

  // Play logged card tick every 2.4s with green flash
  useInterval(() => {
    setPlays((p) => p + 1 + Math.round(Math.random() * 2));
    setPlayFlash(true);
    window.setTimeout(() => setPlayFlash(false), 650);
  }, 2400, visibleActive && !reduced);

  // Plays today + live sparkline point shift every 2.8s
  useInterval(() => {
    setTodayTotal((v) => v + 1 + (Math.random() > 0.5 ? 1 : 0));
    setSparkData((prev) => {
      const last = prev[prev.length - 1];
      const delta = Math.round((Math.random() - 0.32) * 55);
      const next = Math.max(150, Math.min(480, last + delta));
      return [...prev.slice(1), next];
    });
  }, 2800, visibleActive && !reduced);

  // Live audience gentle fluctuation every 3.2s
  useInterval(() => {
    setAudience((a) => Math.max(1180, Math.min(1340, a + Math.round((Math.random() - 0.45) * 14))));
  }, 3200, visibleActive && !reduced);

  // Confetti dot burst on Ad Approved card every 6s
  useInterval(() => {
    setApprovedBurst((b) => b + 1);
  }, 6000, visibleActive && !reduced);

  // Toast pop-ups every 5s, sliding out after 3s
  useEffect(() => {
    if (!visibleActive || reduced) {
      setToastIdx(null);
      return;
    }
    let counter = 0;
    let hideTimer = 0;
    const showNext = () => {
      setToastIdx(counter % TOAST_ITEMS.length);
      counter += 1;
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setToastIdx(null), 3000);
    };
    const initial = window.setTimeout(showNext, 1600);
    const interval = window.setInterval(showNext, 5200);
    return () => {
      window.clearTimeout(initial);
      window.clearTimeout(hideTimer);
      window.clearInterval(interval);
    };
  }, [visibleActive, reduced]);

  // 3D tilt (up to 8deg X/Y) + specular glare + floor reflection shift (desktop fine pointer only)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || reduced || !desktopPointer || !visibleActive) {
      if (el) {
        el.style.setProperty('--px', '0');
        el.style.setProperty('--py', '0');
        el.style.setProperty('--gx', '50%');
        el.style.setProperty('--gy', '25%');
      }
      return;
    }
    const zone = el.closest('section') ?? el;
    let raf = 0;
    const onMove = (e: Event) => {
      const pe = e as PointerEvent;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (pe.clientX - (r.left + r.width / 2)) / (r.width / 1.5)));
        const ny = Math.max(-1, Math.min(1, (pe.clientY - (r.top + r.height / 2)) / (r.height / 1.5)));
        el.style.setProperty('--px', nx.toFixed(3));
        el.style.setProperty('--py', ny.toFixed(3));
        el.style.setProperty('--gx', `${(50 + nx * 36).toFixed(1)}%`);
        el.style.setProperty('--gy', `${(35 + ny * 32).toFixed(1)}%`);
      });
    };
    const reset = () => {
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
      el.style.setProperty('--gx', '35%');
      el.style.setProperty('--gy', '20%');
    };
    zone.addEventListener('pointermove', onMove, { passive: true });
    zone.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(raf);
      zone.removeEventListener('pointermove', onMove);
      zone.removeEventListener('pointerleave', reset);
    };
  }, [reduced, desktopPointer, visibleActive]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(slide + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(slide - 1);
    } else if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      setPlaying((p) => !p);
    }
  };

  const onScreenPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    swipeStartX.current = e.clientX;
  };
  const onScreenPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeStartX.current === null) return;
    const dx = e.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(dx) > 36) {
      go(dx < 0 ? slide + 1 : slide - 1);
    }
  };

  const ad = TV_ADS[slide];
  const transitionKind = TRANSITIONS[stepCount % TRANSITIONS.length];
  const playsFormatted = todayTotal.toLocaleString('en-IN');
  const tickerText = `NOW SERVING · SCREEN 3 · MAIN STREET · ${clockText} · ${playsFormatted} PLAYS TODAY`;

  const triggerApprovedJump = () => {
    setApprovedBurst((b) => b + 1);
    go(slide + 1);
  };

  return (
    <div
      className={`tv-stage ${!visibleActive || reduced ? 'is-paused' : ''} ${desktopPointer ? 'has-tilt' : ''}`}
      ref={stageRef}
      style={{ ['--tv-ad-glow' as string]: ad.glowColor }}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setHeld(false);
      }}
    >
      {/* Dynamic ambient glow behind the TV that shifts color per current ad */}
      <div className="tv-ambient" aria-hidden="true">
        <span className="tv-orb tv-orb-dynamic" />
        <span className="tv-orb tv-orb-violet" />
        <span className="tv-orb tv-orb-emerald" />
      </div>

      {/* Screen reader live announcement for ad changes */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Playing ${String(slide + 1).padStart(2, '0')} of 0${TV_ADS.length}: ${ad.brand} — ${ad.title} ${ad.accent} ${ad.offer}`}
      </div>

      <motion.div
        className="tv-scene"
        initial={reduced ? false : { opacity: 0, y: 40, rotateX: 14 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 20, delay: 0.16 }}
      >
        {/* Toast pop-up zone centered cleanly above top cards (never overlaps TV or cards) */}
        <div className="tv-toast-slot" aria-hidden="true">
          <AnimatePresence mode="wait">
            {toastIdx !== null && (
              <motion.div
                key={`${toastIdx}-${TOAST_ITEMS[toastIdx].text}`}
                className={`tv-toast is-${TOAST_ITEMS[toastIdx].tone}`}
                initial={reduced ? false : { opacity: 0, y: -8, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.95 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="lp-live-dot" />
                <span>{TOAST_ITEMS[toastIdx].text}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Whole TV gently bobs 6px on a 7s idle loop */}
        <div className="tv-bob">
          <div className="tv">
            <div
              className="tv-screen"
              role="region"
              aria-roledescription="carousel"
              aria-label="Example ads playing on an ELB screen"
              tabIndex={0}
              onKeyDown={onKey}
              onPointerDown={onScreenPointerDown}
              onPointerUp={onScreenPointerUp}
            >
              <div className="tv-track">
                {/* CRT power-on flash & expand overlay on initial mount */}
                {!reduced && <span className="tv-power-on" aria-hidden="true" />}

                <AnimatePresence initial={false} mode="sync">
                  <motion.div
                    key={ad.id}
                    className={`tv-ad ${ad.tone} is-transition-${transitionKind}`}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${slide + 1} of ${TV_ADS.length}: ${ad.brand}`}
                    initial={
                      reduced
                        ? false
                        : transitionKind === 'circle'
                          ? { clipPath: 'circle(0% at 50% 50%)', opacity: 0.9 }
                          : transitionKind === 'glitch'
                            ? { opacity: 0, x: 14, skewX: -3 }
                            : { opacity: 0, x: 28, scale: 1.02 }
                    }
                    animate={
                      transitionKind === 'circle'
                        ? { clipPath: 'circle(100% at 50% 50%)', opacity: 1 }
                        : { opacity: 1, x: 0, skewX: 0, scale: 1 }
                    }
                    exit={
                      reduced
                        ? undefined
                        : transitionKind === 'circle'
                          ? { opacity: 0 }
                          : transitionKind === 'glitch'
                            ? { opacity: 0, x: -16, skewX: 2 }
                            : { opacity: 0, x: -24, scale: 0.98 }
                    }
                    transition={{
                      duration: reduced ? 0 : transitionKind === 'circle' ? 0.46 : 0.36,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    {/* Slow Ken-Burns gradient backdrop + floating bokeh circles */}
                    <div className="tv-ad-backdrop" aria-hidden="true">
                      <span className="tv-bokeh tv-bokeh-1" />
                      <span className="tv-bokeh tv-bokeh-2" />
                      <span className="tv-bokeh tv-bokeh-3" />
                    </div>

                    {transitionKind === 'glitch' && !reduced && (
                      <span className="tv-glitch-bar" aria-hidden="true" />
                    )}

                    {/* Left content column */}
                    <div className="tv-ad-copy">
                      <span className="tv-ad-brand">{ad.brand}</span>
                      <span className="tv-ad-kicker">{ad.kicker}</span>

                      <strong className="tv-ad-title">
                        {ad.title.split(' ').map((w, wi) => (
                          <span key={wi} className="tv-ad-word-wrap">
                            <motion.span
                              className="tv-ad-word"
                              initial={reduced ? false : { y: '100%', opacity: 0 }}
                              animate={{ y: '0%', opacity: 1 }}
                              transition={{
                                duration: 0.28,
                                delay: reduced ? 0 : 0.06 + wi * 0.055,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            >
                              {w}
                            </motion.span>
                          </span>
                        )).reduce<ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, ' ', el]), [])}{' '}
                        {ad.accent.split(' ').map((w, wi) => (
                          <span key={`a-${wi}`} className="tv-ad-word-wrap">
                            <motion.em
                              className="tv-ad-word"
                              initial={reduced ? false : { y: '100%', opacity: 0 }}
                              animate={{ y: '0%', opacity: 1 }}
                              transition={{
                                duration: 0.28,
                                delay: reduced ? 0 : 0.14 + wi * 0.055,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            >
                              {w}
                            </motion.em>
                          </span>
                        )).reduce<ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, ' ', el]), [])}
                      </strong>

                      <motion.span
                        className="tv-ad-offer"
                        initial={reduced ? false : { scale: 0.82, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 22, delay: 0.2 }
                        }
                      >
                        {ad.offer}
                      </motion.span>

                      <div className="tv-ad-cta-row">
                        <span className="tv-ad-cta">
                          <span className="tv-ad-cta-ring" aria-hidden="true" />
                          <span>{ad.cta}</span>
                        </span>
                      </div>
                    </div>

                    {/* Right visual column: lazy-loaded animated SVG + pulsing QR mini tile */}
                    <div className="tv-ad-visual" aria-hidden="true">
                      <Suspense fallback={<div className="tv-art-placeholder" />}>
                        <HeroTvSceneArt ad={ad} active={!reduced} reduced={reduced} />
                      </Suspense>
                      <div className="tv-qr-tile">
                        <MiniQrGraphic />
                        <span>{ad.qrLabel}</span>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Screen chrome (always visible above ads) */}
              <span className="tv-scan" aria-hidden="true" />
              <span className="tv-glare" aria-hidden="true" />

              <div className="tv-chrome-top" aria-hidden="true">
                <div className="tv-chrome-left">
                  <span className="tv-live">
                    <span className="lp-live-dot" /> LIVE
                  </span>
                  <span className="tv-chrome-meta">
                    <Wifi size={11} strokeWidth={2.2} />
                    <span>{clockText}</span>
                    <span className="tv-chrome-sep">·</span>
                    <span>Playing {String(slide + 1).padStart(2, '0')}/0{TV_ADS.length}</span>
                  </span>
                </div>
                <TypedRefCode code={ad.ref} reduced={reduced} />
              </div>

              {/* Hover / focus-visible interactive mini control bar inside the screen */}
              <div className="tv-screen-hud">
                <button
                  type="button"
                  className="tv-hud-btn"
                  onClick={() => go(slide - 1)}
                  aria-label="Previous ad"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="tv-hud-btn"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? 'Pause playback' : 'Resume playback'}
                >
                  <PausePlayMorph playing={playing} />
                </button>
                <button
                  type="button"
                  className="tv-hud-btn"
                  onClick={() => go(slide + 1)}
                  aria-label="Next ad"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>

              {/* Bottom news-style scrolling ticker strip */}
              <div className="tv-ticker" aria-hidden="true">
                <div className="tv-ticker-track">
                  <span>{tickerText}</span>
                  <span>{tickerText}</span>
                </div>
              </div>

              {/* Bottom progress bar */}
              <span className="tv-progress" aria-hidden="true">
                <span
                  key={`${slide}-${playing}`}
                  className={running ? '' : 'is-paused'}
                  style={{
                    animationDuration: `${SLIDE_MS}ms`,
                    animationPlayState: running ? 'running' : 'paused',
                    transform: playing ? undefined : 'scaleX(1)',
                  }}
                />
              </span>
            </div>

            {/* Stand + tilt-reactive floor shadow & reflection */}
            <div className="tv-stand" aria-hidden="true">
              <span className="tv-neck" />
              <span className="tv-base" />
              <span className="tv-floor" />
            </div>
          </div>
        </div>

        {/* 4 Floating telemetry cards (20% larger, interactive click-to-jump, spotlight border, non-overlapping) */}
        <div className="tv-cards-layer">
          {/* Card 1: Ad approved · ELB-CAFE-014 (kept on mobile) */}
          <button
            type="button"
            className="tv-card tv-card-approved lp-spot is-mobile-keep"
            onClick={triggerApprovedJump}
            aria-label="Ad approved ELB-CAFE-014 — click to trigger next ad"
          >
            <span className="tv-card-icon is-ok" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" opacity="0.28" />
                <motion.path
                  key={`chk-${approvedBurst}`}
                  d="M8.5 12.5l2.5 2.5 5-5.5"
                  pathLength={1}
                  strokeDasharray="1"
                  initial={reduced ? false : { strokeDashoffset: 1 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              {/* Confetti-dot burst every cycle / click */}
              {!reduced && approvedBurst > 0 && (
                <span key={approvedBurst} className="tv-confetti" aria-hidden="true">
                  <i /><i /><i /><i /><i /><i />
                </span>
              )}
            </span>
            <span className="tv-card-body">
              <strong>Ad approved</strong>
              <small>ELB-CAFE-014</small>
            </span>
          </button>

          {/* Card 2: Play logged · Screen 3 (kept on mobile) */}
          <button
            type="button"
            className={`tv-card tv-card-play lp-spot is-mobile-keep ${playFlash ? 'is-flash' : ''}`}
            onClick={() => go(2)}
            aria-label="Play logged Screen 3 — click to view Gym ad"
          >
            <span className="tv-card-icon" aria-hidden="true"><Radio size={19} /></span>
            <span className="tv-card-body">
              <strong>Play logged</strong>
              <small className="tv-roll-line">
                <span>Screen 3 · #</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={plays}
                    className="tv-roll-num"
                    initial={reduced ? false : { y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={reduced ? undefined : { y: -10, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {plays.toLocaleString('en-IN')}
                  </motion.span>
                </AnimatePresence>
              </small>
            </span>
          </button>

          {/* Card 3: Plays today + live sparkline (desktop/tablet) */}
          <button
            type="button"
            className="tv-card tv-card-today lp-spot"
            onClick={() => go(0)}
            aria-label="Plays today — click to view Salon ad"
          >
            <span className="tv-card-top">
              <small>Plays today</small>
              <TrendingUp size={15} aria-hidden="true" />
            </span>
            <strong><CountUp value={todayTotal} duration={1600} /></strong>
            <LiveSparkline data={sparkData} width={132} height={34} reduced={reduced} />
          </button>

          {/* Card 4: NEW Live audience with animated mini bar equalizer (desktop/tablet) */}
          <button
            type="button"
            className="tv-card tv-card-audience lp-spot"
            onClick={() => go(3)}
            aria-label="Live audience 1,240 views — click to view Clinic ad"
          >
            <span className="tv-card-icon is-lilac" aria-hidden="true">
              <Users size={18} />
            </span>
            <span className="tv-card-body">
              <strong>Live audience</strong>
              <small>{audience.toLocaleString('en-IN')} views</small>
            </span>
            <span className="tv-eq" aria-hidden="true">
              <i /><i /><i /><i /><i />
            </span>
          </button>
        </div>
      </motion.div>

      {/* Accessible carousel controls: 44px morphing pause/play, pill dots with progress fill, counter */}
      <div className="tv-controls">
        <button
          type="button"
          className="lp-icon-btn tv-toggle"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Pause ad slideshow' : 'Play ad slideshow'}
          aria-pressed={!playing}
        >
          <PausePlayMorph playing={playing} />
        </button>

        <div className="tv-dots" role="group" aria-label="Choose ad">
          {TV_ADS.map((a, i) => {
            const isCurrent = i === slide;
            return (
              <button
                key={a.ref}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ad ${i + 1}: ${a.brand}`}
                aria-current={isCurrent ? 'true' : undefined}
              >
                <span className="tv-dot-pill">
                  {isCurrent && (
                    <span
                      key={`${slide}-${playing}`}
                      className={`tv-dot-fill ${running ? '' : 'is-paused'}`}
                      style={{
                        animationDuration: `${SLIDE_MS}ms`,
                        animationPlayState: running ? 'running' : 'paused',
                        transform: playing ? undefined : 'scaleX(1)',
                      }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <span className="tv-now lp-mono" aria-hidden="true">
          {String(slide + 1).padStart(2, '0')} / 0{TV_ADS.length} · {ad.brand}
        </span>
      </div>
    </div>
  );
}
