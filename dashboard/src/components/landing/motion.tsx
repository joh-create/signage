import { useEffect, useRef, useState, type RefObject } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

/** Reactive reduced-motion hook so UI adapts if the user toggles OS motion preferences. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/** True only on desktop fine-pointer devices (disables tilt, magnetic, spotlight on touch/mobile). */
export function useDesktopPointer(): boolean {
  const [ok, setOk] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(hover: hover) and (pointer: fine) and (min-width: 768px)').matches ?? false),
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(hover: hover) and (pointer: fine) and (min-width: 768px)');
    if (!mq) return;
    const onChange = () => setOk(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return ok;
}

/**
 * Tracks whether `ref` is currently visible in the viewport AND the browser tab is visible.
 * Used to pause all off-screen and hidden-tab ambient animations & timers.
 */
export function useVisibilityActive<T extends Element>(ref: RefObject<T>, rootMargin = '80px 0px'): boolean {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin, threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);

  return inView && tabVisible;
}

/**
 * Scroll reveal: adds `.is-in` to every `.lp-reveal` inside `root` as it enters the viewport.
 * Content is only hidden once this hook has armed the root (`data-reveal`), so without JS
 * or with reduced motion everything is simply visible. Transform/opacity only (no CLS).
 * Children marked `.lp-stagger > *` get a 60ms stagger via the --i custom property.
 */
export function useReveal(root: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    el.querySelectorAll<HTMLElement>('.lp-stagger').forEach((group) =>
      Array.from(group.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i))),
    );
    const targets = Array.from(el.querySelectorAll<HTMLElement>('.lp-reveal'));
    el.setAttribute('data-reveal', '');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.1 },
    );
    targets.forEach((t) => io.observe(t));
    return () => {
      io.disconnect();
      el.removeAttribute('data-reveal');
      targets.forEach((t) => t.classList.remove('is-in'));
    };
  }, [root]);
}

/** True once the element has been in view (fires once). Reduced motion: true immediately. */
export function useInView<T extends Element>(threshold = 0.3): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => prefersReducedMotion());
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
}

/** Animates a number from its previous value to `value` when `active`. */
export function useTween(value: number, active: boolean, duration = 1200) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const from = useRef(prefersReducedMotion() ? value : 0);
  useEffect(() => {
    if (!active) return;
    if (prefersReducedMotion()) { setShown(value); from.current = value; return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const v = a + (value - a) * (1 - Math.pow(1 - t, 3));
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, active, duration]);
  return shown;
}

/** Counts up to `value` once visible. Screen readers get the final value only. */
export function CountUp({ value, suffix = '', prefix = '', duration = 1400, decimals = 0 }: { value: number; suffix?: string; prefix?: string; duration?: number; decimals?: number }) {
  const [ref, seen] = useInView<HTMLSpanElement>(0.4);
  const shown = useTween(value, seen, duration);
  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <span ref={ref} className="lp-count">
      <span aria-hidden>{prefix}{fmt(shown)}{suffix}</span>
      <span className="sr-only">{prefix}{fmt(value)}{suffix}</span>
    </span>
  );
}

/** Runs `fn` every `ms` while `active`, the tab is visible and motion is allowed. */
export function useInterval(fn: () => void, ms: number, active = true) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const id = window.setInterval(() => { if (!document.hidden) saved.current(); }, ms);
    return () => window.clearInterval(id);
  }, [ms, active]);
}

/**
 * Cursor-following spotlight: writes --mx / --my on any `.lp-spot` under `root`
 * (one delegated listener, no re-renders).
 */
export function useSpotlight(root: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el || !window.matchMedia?.('(hover: hover)').matches) return;
    const onMove = (e: PointerEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.lp-spot');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    return () => el.removeEventListener('pointermove', onMove);
  }, [root]);
}

/** Smooth path through points (Catmull-Rom → cubic Bézier). */
export function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Tiny inline sparkline that draws itself once in view. */
export function Sparkline({ data, className = '', width = 96, height = 28 }: { data: number[]; className?: string; width?: number; height?: number }) {
  const [ref, seen] = useInView<SVGSVGElement>(0.5);
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / (max - min || 1)) * (height - 6)] as [number, number]);
  return (
    <svg ref={ref} className={`lp-spark ${seen ? 'is-drawn' : ''} ${className}`} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden focusable="false">
      <path d={smoothPath(pts)} pathLength={1} />
    </svg>
  );
}
