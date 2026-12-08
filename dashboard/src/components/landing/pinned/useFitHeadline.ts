import { useLayoutEffect, type RefObject } from 'react';
import { FIT } from './heroConfig';

/**
 * Fit-text for the poster headline. Sets on the hero root:
 *  --ph-fs       font size (px) so the longest line is FIT.targetVw wide, height-limited
 *  --ph-pad-top  top padding so the first line's cap tops sit below the floating nav + pink pill
 *  --ph-nav-b    bottom edge of the nav (px), used to place the pill
 */
export function useFitHeadline(rootRef: RefObject<HTMLElement>) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = root?.querySelector<HTMLElement>('.ph-stage');
    if (!root || !stage) return;
    let raf = 0;

    const fit = () => {
      const lines = Array.from(root.querySelectorAll<HTMLElement>('.ph-inner'));
      const head = root.querySelector<HTMLElement>('.ph-head');
      if (!lines.length || !head) return;
      const nav = document.querySelector<HTMLElement>('.lp-nav');
      const navBottom = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 80;
      root.style.setProperty('--ph-nav-b', `${Math.round(navBottom)}px`);

      // Cap-top offset inside a line box (line-height < 1 pushes glyphs above the box), per 100px.
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = `100px ${getComputedStyle(head).fontFamily}`;
      const m = ctx.measureText('H');
      const capTop = (FIT.lineHeight * 100 - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
      const wantCapTop = navBottom + FIT.navGap + FIT.pill;

      const probe = 100;
      root.style.setProperty('--ph-fs', `${probe}px`);
      const widest = Math.max(...lines.map((el) => el.offsetWidth));
      if (!widest) return;
      const byWidth = (probe * window.innerWidth * (FIT.targetVw / 100)) / widest;
      const avail = (stage.clientHeight - FIT.bottomRow - wantCapTop) * FIT.heightSlack;
      const byHeight = avail / (lines.length * FIT.lineHeight - capTop / 100);
      const fs = Math.floor(Math.min(byWidth, byHeight));
      root.style.setProperty('--ph-fs', `${fs}px`);
      root.style.setProperty('--ph-pad-top', `${Math.max(0, Math.round(wantCapTop - (capTop * fs) / 100))}px`);
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    };
    fit();
    const settle = window.setTimeout(fit, 1500); // the floating nav animates in; measure it again once settled
    const ro = new ResizeObserver(schedule);
    ro.observe(stage);
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [rootRef]);
}
