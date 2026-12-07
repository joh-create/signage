import { useEffect, useRef, type RefObject } from 'react';
import { useDesktopPointer, usePrefersReducedMotion } from './motion';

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

    </div>
  );
}
