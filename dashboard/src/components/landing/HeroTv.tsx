import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BadgeCheck, Pause, Play, Radio, TrendingUp } from 'lucide-react';
import { TV_ADS } from './data';
import { CountUp, Sparkline, prefersReducedMotion, useInterval } from './motion';

const SLIDE_MS = 5000;
const TODAY = [120, 180, 160, 240, 220, 310, 290, 360, 342, 410];

/**
 * Premium TV mockup: thin-bezel glass TV on a metal stand, tilted in 3D with a pointer parallax.
 * The screen is an accessible auto-rotating carousel (pause/play, dots, arrow keys; pauses on
 * hover/focus, hidden tab and reduced motion). Three glass status cards float on separate depth
 * layers in the free space above and beside the stand, never over the screen.
 */
export function HeroTv() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [held, setHeld] = useState(false);
  const [plays, setPlays] = useState(18402);
  const running = playing && !held;

  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => { if (!document.hidden) setSlide((s) => (s + 1) % TV_ADS.length); }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [running, slide]);

  useInterval(() => setPlays((p) => p + 1 + Math.round(Math.random() * 2)), 2400);

  // Pointer parallax (fine pointers only, never with reduced motion). Writes CSS vars, no re-render.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || prefersReducedMotion() || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    const zone = el.closest('section') ?? el;
    let raf = 0;
    const onMove = (e: Event) => {
      const pe = e as PointerEvent;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, (pe.clientX - (r.left + r.width / 2)) / (r.width / 1.2)));
        const y = Math.max(-1, Math.min(1, (pe.clientY - (r.top + r.height / 2)) / (r.height / 1.2)));
        el.style.setProperty('--px', x.toFixed(3));
        el.style.setProperty('--py', y.toFixed(3));
      });
    };
    const reset = () => { el.style.setProperty('--px', '0'); el.style.setProperty('--py', '0'); };
    zone.addEventListener('pointermove', onMove, { passive: true });
    zone.addEventListener('pointerleave', reset);
    return () => { cancelAnimationFrame(raf); zone.removeEventListener('pointermove', onMove); zone.removeEventListener('pointerleave', reset); };
  }, []);

  const go = (i: number) => setSlide((i + TV_ADS.length) % TV_ADS.length);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(slide + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(slide - 1); }
  };
  const ad = TV_ADS[slide];

  return (
    <div
      className="tv-stage"
      ref={stageRef}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHeld(false); }}
    >
      <div className="tv-ambient" aria-hidden>
        <span className="tv-orb tv-orb-violet" />
        <span className="tv-orb tv-orb-emerald" />
        {Array.from({ length: 7 }, (_, i) => <i key={i} className="tv-particle" style={{ ['--k' as string]: i }} />)}
      </div>

      <div className="tv-scene">
        <div className="tv">
          <div
            className="tv-screen"
            role="region"
            aria-roledescription="carousel"
            aria-label="Example ads playing on an ELB screen"
            tabIndex={0}
            onKeyDown={onKey}
          >
            <div className="tv-track" aria-live={running ? 'off' : 'polite'}>
              {TV_ADS.map((a, i) => (
                <div
                  key={a.ref}
                  className={`tv-ad ${a.tone} ${i === slide ? 'is-active' : ''} ${i === (slide - 1 + TV_ADS.length) % TV_ADS.length ? 'is-prev' : ''}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} of ${TV_ADS.length}: ${a.brand}`}
                  aria-hidden={i !== slide}
                >
                  <span className="tv-ad-brand">{a.brand}</span>
                  <span className="tv-ad-kicker">{a.kicker}</span>
                  <strong className="tv-ad-title">{a.title} <em>{a.accent}</em></strong>
                  <span className="tv-ad-offer">{a.offer}</span>
                </div>
              ))}
            </div>
            <span className="tv-scan" aria-hidden />
            <span className="tv-glare" aria-hidden />
            <span className="tv-live" aria-hidden><span className="lp-live-dot" /> Live</span>
            <span className="tv-ref" aria-hidden>{ad.ref}</span>
            <span className="tv-progress" aria-hidden>
              <span key={`${slide}-${playing}`} className={running ? '' : 'is-paused'} style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: running ? 'running' : 'paused', transform: playing ? undefined : 'scaleX(1)' }} />
            </span>
          </div>
          <div className="tv-stand" aria-hidden>
            <span className="tv-neck" />
            <span className="tv-base" />
            <span className="tv-floor" />
          </div>
        </div>

        <div className="tv-card tv-card-approved" aria-hidden>
          <span className="tv-card-icon is-ok"><BadgeCheck size={17} /></span>
          <span><strong>Ad approved</strong><small>ELB-CAFE-014</small></span>
        </div>
        <div className="tv-card tv-card-play" aria-hidden>
          <span className="tv-card-icon"><Radio size={17} /></span>
          <span><strong>Play logged</strong><small>Screen 3 · 12:04 · #{plays.toLocaleString('en-IN')}</small></span>
        </div>
        <div className="tv-card tv-card-today" aria-hidden>
          <span className="tv-card-top"><small>Plays today</small><TrendingUp size={14} /></span>
          <strong><CountUp value={4128} duration={1800} /></strong>
          <Sparkline data={TODAY} width={120} height={30} />
        </div>
      </div>

      <div className="tv-controls">
        <button
          type="button"
          className="lp-icon-btn tv-toggle"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Pause ad slideshow' : 'Play ad slideshow'}
          aria-pressed={!playing}
        >
          {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
        </button>
        <div className="tv-dots" role="group" aria-label="Choose ad">
          {TV_ADS.map((a, i) => (
            <button key={a.ref} type="button" onClick={() => go(i)} aria-label={`Show ad ${i + 1}: ${a.brand}`} aria-current={i === slide}>
              <span />
            </button>
          ))}
        </div>
        <span className="tv-now lp-mono" aria-hidden>{String(slide + 1).padStart(2, '0')} / 0{TV_ADS.length} · {ad.brand}</span>
      </div>
    </div>
  );
}
