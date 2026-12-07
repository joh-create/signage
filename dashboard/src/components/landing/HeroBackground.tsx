import { Suspense, lazy, useEffect, useRef, type RefObject } from 'react';
import { MapPin } from 'lucide-react';
import { useDesktopPointer, usePrefersReducedMotion } from './motion';

const HeroGraphicsSvg = lazy(() => import('./HeroGraphicsSvg'));

interface ParticleSpec {
  left: string;
  size: number;
  duration: number;
  delay: number;
  driftX: number;
  opacity: number;
}

// 24 deterministic particles so SSR/hydration and renders are consistent; first 8 shown on mobile.
const PARTICLES: ParticleSpec[] = Array.from({ length: 24 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const s2 = Math.sin(i * 93.9898 + 19.133) * 23421.631;
  const r2 = s2 - Math.floor(s2);
  const s3 = Math.sin(i * 41.1234 + 61.7) * 19283.41;
  const r3 = s3 - Math.floor(s3);
  return {
    left: `${(3 + ((i * 4.1 + r1 * 3.5) % 94)).toFixed(2)}%`,
    size: 2 + Math.round(r2 * 2.5),
    duration: 12 + Math.round(r3 * 14),
    delay: -Math.round(r1 * 20),
    driftX: Math.round((r2 - 0.5) * 26),
    opacity: 0.22 + r3 * 0.4,
  };
});

const LOCATION_PINS = [
  { label: 'Main Street', cls: 'lp-loc-pin-1', delay: '0s' },
  { label: 'City Mall', cls: 'lp-loc-pin-2', delay: '-2.2s' },
  { label: 'Food Court', cls: 'lp-loc-pin-3', delay: '-4.4s' },
];

export function HeroBackground({
  heroRef,
  active,
}: {
  heroRef: RefObject<HTMLElement>;
  active: boolean;
}) {
  const spotRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();

  // Lerped mouse spotlight following cursor across the hero (desktop only).
  useEffect(() => {
    const hero = heroRef.current;
    const spot = spotRef.current;
    if (!hero || !spot || !desktopPointer || reduced || !active) return;

    let targetX = hero.clientWidth * 0.62;
    let targetY = hero.clientHeight * 0.42;
    let curX = targetX;
    let curY = targetY;
    let raf = 0;
    let hovering = false;

    const tick = () => {
      curX += (targetX - curX) * 0.12;
      curY += (targetY - curY) * 0.12;
      spot.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0)`;
      if (hovering || Math.abs(targetX - curX) > 0.4 || Math.abs(targetY - curY) > 0.4) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = hero.getBoundingClientRect();
      targetX = e.clientX - r.left;
      targetY = e.clientY - r.top;
      if (!hovering) {
        hovering = true;
        spot.style.opacity = '1';
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onLeave = () => {
      hovering = false;
      spot.style.opacity = '0';
    };

    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
    };
  }, [heroRef, desktopPointer, reduced, active]);

  return (
    <div className={`lp-hero-bg ${!active || reduced ? 'is-paused' : ''}`} aria-hidden="true">
      {/* 3 slowly drifting blurred orbs (violet, lilac, emerald) with mix-blend-mode: screen, opacity 0.35 */}
      <div className="lp-hero-mesh">
        <span className="lp-mesh-orb lp-mesh-violet" />
        <span className="lp-mesh-orb lp-mesh-lilac" />
        <span className="lp-mesh-orb lp-mesh-emerald" />
      </div>

      {/* Grid texture with radial mask + slow horizontal scan beam every 8s at 6% opacity */}
      <span className="lp-hero-grid" />
      <span className="lp-hero-scan-beam" />

      {/* Lerped desktop cursor spotlight */}
      {desktopPointer && !reduced && <div ref={spotRef} className="lp-hero-spotlight" />}

      {/* 24 floating particles (CSS hides 16 on mobile < 768px to keep 8) */}
      <div className="lp-hero-particles">
        {PARTICLES.map((p, i) => (
          <i
            key={i}
            className={`lp-hero-particle ${i >= 8 ? 'lp-particle-desktop' : ''}`}
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size}px`,
              opacity: p.opacity,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              ['--dx' as string]: `${p.driftX}px`,
            }}
          />
        ))}
      </div>

      {/* Lazy-loaded decorative broadcast rings, signal arcs & "+"/dot markers */}
      <Suspense fallback={null}>
        <HeroGraphicsSvg />
      </Suspense>

      {/* Small floating location pin badges drifting gently on different phases */}
      <div className="lp-hero-pins">
        {LOCATION_PINS.map((pin) => (
          <span
            key={pin.label}
            className={`lp-loc-pin ${pin.cls}`}
            style={{ animationDelay: pin.delay }}
          >
            <span className="lp-loc-pin-ring" />
            <MapPin size={11} strokeWidth={2.2} />
            <span>{pin.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
