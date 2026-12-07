import { useEffect, useRef, useState } from 'react';
import { Check, Radio } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  useDesktopPointer,
  useInView,
  useInterval,
  usePrefersReducedMotion,
  useVisibilityActive,
} from './motion';

const CYCLE_MS = 6000;

/**
 * Premium Final CTA TV ("ON AIR"): thin glass bezel, metallic stand with floor reflection,
 * 3D tilt & specular glare (desktop), CRT power-on flash on scroll into view,
 * 3 cycling states ("ON AIR", mini ad preview, live counter), radar ring & floating chips.
 */
export function FinalCtaTv() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [inViewRef, seen] = useInView<HTMLDivElement>(0.25);
  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();
  const visibleActive = useVisibilityActive(stageRef);

  const [stateIdx, setStateIdx] = useState(0);
  const [liveCount, setLiveCount] = useState(4157);
  const active = seen && visibleActive && !reduced;

  // Cycle through the 3 mini screen states every 6s
  useInterval(() => {
    setStateIdx((s) => (s + 1) % 3);
  }, CYCLE_MS, active);

  // Tick live counter gently when active
  useInterval(() => {
    setLiveCount((c) => c + 1 + (Math.random() > 0.6 ? 1 : 0));
  }, 2500, active);

  // 3D tilt (max 8deg) + moving specular glare (desktop fine pointer only)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || reduced || !desktopPointer || !visibleActive) {
      if (el) {
        el.style.setProperty('--px', '0');
        el.style.setProperty('--py', '0');
        el.style.setProperty('--gx', '35%');
        el.style.setProperty('--gy', '20%');
      }
      return;
    }
    const zone = el.closest('.lp-final-card') ?? el;
    let raf = 0;
    const onMove = (e: Event) => {
      const pe = e as PointerEvent;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (pe.clientX - (r.left + r.width / 2)) / (r.width / 1.4)));
        const ny = Math.max(-1, Math.min(1, (pe.clientY - (r.top + r.height / 2)) / (r.height / 1.4)));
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

  const setRefs = (node: HTMLDivElement | null) => {
    (stageRef as { current: HTMLDivElement | null }).current = node;
    (inViewRef as { current: HTMLDivElement | null }).current = node;
  };

  return (
    <div
      ref={setRefs}
      className={`fcta-tv-stage ${!visibleActive || reduced ? 'is-paused' : ''} ${desktopPointer ? 'has-tilt' : ''}`}
      aria-hidden="true"
    >
      {/* Soft white glow + slow rotating conic glow behind TV (no decorative rings or particles) */}
      <div className="fcta-ambient">
        <span className="fcta-conic-glow" />
        <span className="fcta-white-glow" />
      </div>

      {/* TV mounts with spring rise + CRT power-on flash when scrolled into view */}
      <motion.div
        className="fcta-tv-wrap"
        initial={reduced ? false : { opacity: 0, y: 36, rotateX: 12 }}
        animate={seen ? { opacity: 1, y: 0, rotateX: 0 } : { opacity: 0, y: 36, rotateX: 12 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 130, damping: 20 }}
      >
        <div className="fcta-tv">
          <div className="fcta-screen">
            <div className="fcta-track">
              {seen && !reduced && <span className="tv-power-on" />}

              {/* Rotating radar / broadcast ring inside screen */}
              <svg className="fcta-radar" viewBox="0 0 200 200" fill="none">
                <circle cx="100" cy="100" r="68" stroke="rgba(187, 163, 247, 0.14)" strokeWidth="1" strokeDasharray="4 6" />
                <circle cx="100" cy="100" r="46" stroke="rgba(110, 231, 183, 0.14)" strokeWidth="1" />
                <path d="M100 100 L160 56" stroke="url(#fcta-sweep)" strokeWidth="18" strokeLinecap="round" opacity="0.22" />
                <defs>
                  <linearGradient id="fcta-sweep" x1="100" y1="100" x2="160" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#A78BFA" stopOpacity="0" />
                    <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0.8" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Top chrome inside CTA screen: REC dot + audio equalizer */}
              <div className="fcta-top-bar">
                <span className="fcta-rec">
                  <span className="fcta-rec-dot" /> REC
                </span>
                <span className="fcta-eq">
                  <i /><i /><i /><i />
                </span>
              </div>

              {/* 3 cycling states */}
              <div className="fcta-center">
                <AnimatePresence mode="wait">
                  {stateIdx === 0 && (
                    <motion.div
                      key="on-air"
                      className="fcta-state fcta-state-onair"
                      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <strong className="fcta-serif">
                        ON <em>AIR</em>
                      </strong>
                    </motion.div>
                  )}

                  {stateIdx === 1 && (
                    <motion.div
                      key="mini-ad"
                      className="fcta-state fcta-state-ad"
                      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <span className="fcta-ad-tag">NOW PLAYING · ELB-CAFE-014</span>
                      <strong className="fcta-ad-mini-title">Bean &amp; Brew Café</strong>
                      <span className="fcta-ad-mini-pill">Buy 1 get 1 · 7–11am</span>
                    </motion.div>
                  )}

                  {stateIdx === 2 && (
                    <motion.div
                      key="counter"
                      className="fcta-state fcta-state-counter"
                      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.strong
                          key={liveCount}
                          className="fcta-count-num"
                          initial={reduced ? false : { y: 12, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={reduced ? undefined : { y: -12, opacity: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {liveCount.toLocaleString('en-IN')}
                        </motion.strong>
                      </AnimatePresence>
                      <span className="fcta-count-sub">plays today</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <span className="fcta-caption">BROADCASTING TO 120+ SCREENS</span>
            </div>

            {/* CRT scanlines 6% + specular glare + thin progress bar */}
            <span className="fcta-scan" />
            <span className="tv-glare" />
            <span className="tv-progress">
              <span
                key={stateIdx}
                style={{
                  animationDuration: `${CYCLE_MS}ms`,
                  animationPlayState: active ? 'running' : 'paused',
                  transform: active ? undefined : 'scaleX(1)',
                }}
              />
            </span>
          </div>

          <div className="tv-stand fcta-stand">
            <span className="tv-neck" />
            <span className="tv-base" />
            <span className="tv-floor" />
          </div>
        </div>

        {/* 2 small glass floating chips */}
        <div className="fcta-chip fcta-chip-approved">
          <span className="fcta-chip-ico is-ok">
            <Check size={12} strokeWidth={2.8} />
          </span>
          <span>Ad approved</span>
        </div>
        <div className="fcta-chip fcta-chip-live">
          <span className="fcta-chip-ico">
            <Radio size={12} />
          </span>
          <span>Live · Screen 3</span>
        </div>
      </motion.div>
    </div>
  );
}

const MINI_BARS = [42, 58, 51, 66, 61, 78, 88];

/** Floating mini dashboard beside the CTA TV (decorative; bars grow in once seen). */
export function CtaMiniDash() {
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  return (
    <div ref={ref} className={`fcta-dash ${seen ? 'is-in' : ''}`} aria-hidden="true">
      <div className="fcta-dash-top">
        <span className="fcta-dash-title">Plays this week</span>
        <span className="fcta-dash-live"><Radio size={12} /> Live</span>
      </div>
      <strong className="fcta-dash-num">3,140</strong>
      <span className="fcta-dash-delta"><Check size={12} /> +18% vs last week</span>
      <div className="fcta-dash-bars">
        {MINI_BARS.map((v, i) => <i key={i} style={{ height: `${v}%`, transitionDelay: `${i * 60}ms` }} />)}
      </div>
    </div>
  );
}
