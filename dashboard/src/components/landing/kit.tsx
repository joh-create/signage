/**
 * Landing motion kit: smooth scroll, Reveal, Parallax, Magnetic, SplitHeading, SpotlightCard.
 * Rules: transform/opacity only, trigger once, final static state under reduced motion,
 * cursor effects only on desktop fine pointers.
 */
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import Lenis from 'lenis';
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionStyle,
  type MotionValue,
} from 'framer-motion';
import { useDesktopPointer, usePrefersReducedMotion } from './motion';

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/* ------------------------------------------------------------------ smooth scroll */
let lenisInstance: Lenis | null = null;
/** The active Lenis instance (null under reduced motion or before mount). */
export const getLenis = () => lenisInstance;

/** Space kept between the viewport top and an anchor's landing point (floating nav 16 + 64 + gap). */
const ANCHOR_GAP = 104;

/** Document Y of an element's layout box, ignoring CSS transforms (reveal/parallax offsets). */
function layoutTop(el: HTMLElement) {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return y;
}

/**
 * Where an anchor should land. Sections overlap the previous section's curved bottom
 * (negative margin + tall top padding), so their top edge sits far above the content.
 * Land on the section heading instead, just below the nav.
 */
function anchorY(target: HTMLElement) {
  const head = target.tagName === 'SECTION' ? target.querySelector<HTMLElement>('.lp-head') : null;
  const el = head ?? target;
  return Math.max(0, layoutTop(el) - ANCHOR_GAP);
}

/** Smooth-scroll to an in-page anchor ("#dashboard"), correcting once for late layout shifts. */
export function scrollToAnchor(hash: string) {
  const target = document.getElementById(decodeURIComponent(hash.replace(/^#/, '')));
  if (!target) return false;
  const lenis = lenisInstance;
  if (!lenis) {
    window.scrollTo({ top: anchorY(target), behavior: 'auto' });
    return true;
  }
  lenis.scrollTo(anchorY(target), {
    duration: 1.1,
    force: true, // the mobile drawer may still have Lenis stopped at click time
    onComplete: () => {
      // Lazy content or entrance animations may have moved the target while scrolling.
      const y = anchorY(target);
      if (Math.abs(window.scrollY - y) > 4) lenis.scrollTo(y, { duration: 0.4, force: true });
    },
  });
  return true;
}

/** Lenis smooth scrolling for the landing page; in-page anchors land on the section heading. */
export function useSmoothScroll() {
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!reduced) {
      const lenis = new Lenis({
        autoRaf: true,
        duration: 1.1,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      });
      lenisInstance = lenis;
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      const hash = a?.getAttribute('href');
      if (!a || !hash || hash === '#' || hash === '#main') return;
      if (!scrollToAnchor(hash)) return;
      e.preventDefault();
      history.replaceState(history.state, '', hash);
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      const lenis = lenisInstance;
      if (lenis) {
        lenis.destroy();
        lenisInstance = null;
      }
    };
  }, [reduced]);
}

/* ------------------------------------------------------------------ useOffscreenPause */
/**
 * Pauses infinite CSS animations (orbs, glows, marquees) in `main > section`s that are off-screen by toggling
 * `.is-offscreen` (see landing-perf.css). Off-screen work is wasted frames, and it adds up on slow GPUs.
 */
export function useOffscreenPause(root: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('is-offscreen', !e.isIntersecting)),
      { rootMargin: '120px 0px' },
    );
    el.querySelectorAll(':scope > main > section, :scope > main > div, :scope > footer').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [root]);
}

/* ------------------------------------------------------------------ Reveal */
/** Fade + 24px slide-up once in view. `stagger` staggers direct children marked with <RevealItem>. */
export function Reveal({
  as = 'div',
  children,
  className,
  delay = 0,
  stagger,
  style,
  id,
}: {
  as?: 'div' | 'section' | 'ul' | 'ol' | 'li' | 'article' | 'header';
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
  style?: CSSProperties;
  id?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const Tag = motion[as] as ElementType;
  if (reduced) {
    const Plain = as as ElementType;
    return <Plain className={className} style={style} id={id}>{children}</Plain>;
  }
  return (
    <Tag
      id={id}
      className={className}
      style={style}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      variants={{
        hidden: stagger ? {} : { opacity: 0, y: 24 },
        shown: stagger
          ? { transition: { staggerChildren: stagger, delayChildren: delay } }
          : { opacity: 1, y: 0, transition: { duration: 0.6, delay, ease: EASE_OUT } },
      }}
    >
      {children}
    </Tag>
  );
}

/** Child of a staggered <Reveal>. */
export function RevealItem({ as = 'div', children, className, style }: { as?: 'div' | 'li' | 'article'; children: ReactNode; className?: string; style?: CSSProperties }) {
  const reduced = usePrefersReducedMotion();
  if (reduced) {
    const Plain = as as ElementType;
    return <Plain className={className} style={style}>{children}</Plain>;
  }
  const Tag = motion[as] as ElementType;
  return (
    <Tag
      className={className}
      style={style}
      variants={{ hidden: { opacity: 0, y: 24 }, shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } } }}
    >
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ SplitHeading */
/**
 * Word-by-word reveal. Descender-safe: each word is an inline-block mask with
 * padding-bottom .18em / margin-bottom -.18em, and real spaces sit between words.
 * Without motion the final visible state renders as-is.
 * Wrap an accent word in `*asterisks*` to render it as <em>.
 */
export function SplitHeading({
  text,
  as: Tag = 'h2',
  className,
  id,
  delay = 0,
}: {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  id?: string;
  delay?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState(reduced);
  const words = text.split(' ');

  useEffect(() => {
    if (reduced || shown) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setShown(true); return; }
    // Reveal when it enters the viewport, or if it is already above it (e.g. page restored mid-scroll).
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting || e.boundingClientRect.top < 0) setShown(true);
    }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced, shown]);

  return (
    <Tag ref={ref} className={className} id={id}>
      <span className="sr-only">{text.replace(/\*/g, '')}</span>
      <motion.span
        aria-hidden="true"
        initial={reduced ? false : 'hidden'}
        animate={shown || reduced ? 'shown' : 'hidden'}
        transition={{ staggerChildren: 0.06, delayChildren: delay }}
      >
        {words.map((raw, i) => {
          const accent = raw.startsWith('*');
          const word = raw.replace(/\*/g, '');
          const inner = (
            <motion.span
              className="kit-word-inner"
              variants={{ hidden: { y: '110%', opacity: 0 }, shown: { y: '0%', opacity: 1, transition: { duration: 0.55, ease: EASE_OUT } } }}
            >
              {accent ? <em>{word}</em> : word}
            </motion.span>
          );
          return (
            <span key={`${word}-${i}`}>
              <span className="kit-word">{inner}</span>
              {i < words.length - 1 ? ' ' : null}
            </span>
          );
        })}
      </motion.span>
    </Tag>
  );
}

/* ------------------------------------------------------------------ Magnetic */
/** Pulls its child up to `strength` px toward a nearby cursor (desktop only). */
export function Magnetic({ children, strength = 8, className }: { children: ReactNode; strength?: number; className?: string }) {
  const desktop = useDesktopPointer();
  const reduced = usePrefersReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 300, damping: 22, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 300, damping: 22, mass: 0.5 });
  const on = desktop && !reduced;
  const move = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (!on) return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set(((e.clientX - r.left) / r.width - 0.5) * 2 * strength);
    y.set(((e.clientY - r.top) / r.height - 0.5) * 2 * strength);
  };
  const leave = () => { x.set(0); y.set(0); };
  return (
    <motion.span className={`kit-magnetic ${className ?? ''}`} style={on ? { x: sx, y: sy } : undefined} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </motion.span>
  );
}

/* ------------------------------------------------------------------ SpotlightCard */
/** Card with a cursor-following border glow (writes --mx/--my; CSS draws the glow). */
export function SpotlightCard({
  as = 'article',
  children,
  className = '',
  style,
  ...rest
}: {
  as?: 'article' | 'div' | 'li';
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  'aria-labelledby'?: string;
}) {
  const Tag = as as ElementType;
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <Tag className={`kit-spot ${className}`} style={style} onPointerMove={onMove} {...rest}>
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ Parallax */
interface ParallaxCtx { mx: MotionValue<number>; my: MotionValue<number>; scroll: MotionValue<number>; enabled: boolean }
const ParallaxContext = createContext<ParallaxCtx | null>(null);

/**
 * Provides pointer (-1..1, springed) and scroll (0..1 across `target`) progress to <Parallax>
 * layers. Pointer tracking only on desktop fine pointers and only while `active`.
 */
export function ParallaxScene({ target, active, children }: { target: RefObject<HTMLElement>; active: boolean; children: ReactNode }) {
  const reduced = usePrefersReducedMotion();
  const desktop = useDesktopPointer();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 60, damping: 18, mass: 0.6 });
  const my = useSpring(rawY, { stiffness: 60, damping: 18, mass: 0.6 });
  const { scrollYProgress } = useScroll({ target, offset: ['start start', 'end start'] });
  const enabled = !reduced;

  useEffect(() => {
    const el = target.current;
    if (!el || !desktop || reduced || !active) return;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      rawX.set(((e.clientX - r.left) / r.width - 0.5) * 2);
      rawY.set(((e.clientY - r.top) / r.height - 0.5) * 2);
    };
    const onLeave = () => { rawX.set(0); rawY.set(0); };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [target, desktop, reduced, active, rawX, rawY]);

  return <ParallaxContext.Provider value={{ mx, my, scroll: scrollYProgress, enabled }}>{children}</ParallaxContext.Provider>;
}

/**
 * A parallax layer. `depth` = max pointer shift in px; `speed` = px moved per full hero scroll
 * (positive moves up faster than the page). Works outside a ParallaxScene as a plain div.
 */
export function Parallax({
  depth = 12,
  speed = 0,
  className,
  style,
  children,
  decorative = true,
}: {
  depth?: number;
  speed?: number;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const ctx = useContext(ParallaxContext);
  const fallback = useMotionValue(0);
  const mx = ctx?.mx ?? fallback;
  const my = ctx?.my ?? fallback;
  const sc = ctx?.scroll ?? fallback;
  const x = useTransform(mx, (v) => v * depth);
  const y = useTransform([my, sc] as MotionValue<number>[], ([a, b]: number[]) => a * depth - b * speed);
  const on = Boolean(ctx?.enabled);
  return (
    <motion.div className={className} style={(on ? { ...style, x, y } : style) as MotionStyle} aria-hidden={decorative || undefined}>
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ DrawSVG */
/** Paths inside draw themselves (stroke-dashoffset) once in view; add `.kit-draw` paths with pathLength=1. */
export function DrawSVG({ children, className = '', viewBox, delay = 0 }: { children: ReactNode; className?: string; viewBox: string; delay?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <svg ref={ref} viewBox={viewBox} className={`kit-drawsvg ${seen ? 'is-drawn' : ''} ${className}`} style={{ ['--draw-delay' as string]: `${delay}ms` }} aria-hidden focusable="false">
      {children}
    </svg>
  );
}

/* ------------------------------------------------------------------ FloatingImage */
/**
 * Decorative card that drifts slowly and diagonally (14–22s, alternate) with a slight rotation.
 * `variant` (0–3) picks the drift path/direction; `delay` offsets the phase.
 */
export function FloatingImage({ children, className = '', variant = 0, duration = 18, delay = 0, style }: {
  children: ReactNode; className?: string; variant?: 0 | 1 | 2 | 3; duration?: number; delay?: number; style?: CSSProperties;
}) {
  return (
    <span
      className={`kit-float kit-float-${variant} ${className}`}
      style={{ ...style, animationDuration: `${duration}s`, animationDelay: `${-delay}s` }}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ CustomCursor */
/**
 * Desktop-only (>=1024px, fine pointer) 10px dot + 28px lerped ring. Over an element tagged
 * `data-cursor="Label"` (only buttons, linked cards, the reel) a small label pill appears beside
 * the ring; it never grows into a bubble over text. Hidden on touch and reduced motion.
 */
export function CustomCursor() {
  const finePointer = useDesktopPointer();
  const wide = useMediaQuery('(min-width: 1024px)');
  const desktop = finePointer && wide;
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const on = desktop && !reduced;

  useEffect(() => {
    if (!on) return;
    const root = rootRef.current;
    const dot = dotRef.current;
    const ring = ringRef.current;
    const labelEl = labelRef.current;
    if (!root || !dot || !ring || !labelEl) return;
    document.documentElement.classList.add('has-kit-cursor');

    let tx = -100, ty = -100, rx = -100, ry = -100, raf = 0;
    let lastTarget: EventTarget | null = null;
    let shown = false;
    let scrollTimer = 0;

    // One frame loop writes both transforms (compositor-only); it parks itself once the ring catches up.
    const tick = () => {
      rx += (tx - rx) * 0.28;
      ry += (ty - ry) * 0.28;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = Math.abs(tx - rx) + Math.abs(ty - ry) > 0.3 ? requestAnimationFrame(tick) : 0;
    };

    // Content scrolls under a still pointer, so the hovered element is re-read after scrolling settles.
    // Only runs when the element under the pointer changed; classes and label are written directly (no React renders).
    const readTarget = (t: HTMLElement | null) => {
      const tagged = t?.closest<HTMLElement>('[data-cursor]');
      const inHero = Boolean(t?.closest('.lp-hero'));
      const interactive = Boolean(tagged || t?.closest('a, button, [role="tab"], summary, [role="button"]'));
      const label = inHero ? null : tagged?.dataset.cursor || null;
      root.classList.toggle('is-plain', inHero || !interactive);
      root.classList.toggle('has-label', Boolean(label));
      root.classList.toggle('is-hot', Boolean(!inHero && interactive && !tagged));
      if (labelEl.textContent !== (label ?? '')) labelEl.textContent = label ?? '';
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX; ty = e.clientY;
      dot.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      if (!shown) { shown = true; rx = tx; ry = ty; root.classList.add('is-visible'); }
      if (e.target !== lastTarget) { lastTarget = e.target; readTarget(e.target as HTMLElement | null); }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      if (tx < 0) return;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        const el = document.elementFromPoint(tx, ty);
        lastTarget = el;
        readTarget(el as HTMLElement | null);
      }, 120);
    };
    const onLeave = () => { shown = false; root.classList.remove('is-visible'); };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(scrollTimer);
      document.documentElement.classList.remove('has-kit-cursor');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [on]);

  if (!on) return null;
  return (
    <div ref={rootRef} className="kit-cursor is-plain" aria-hidden="true">
      <div ref={ringRef} className="kit-cursor-ring"><span ref={labelRef} /></div>
      <div ref={dotRef} className="kit-cursor-dot" />
    </div>
  );
}

/* ------------------------------------------------------------------ ProgressRail */
/** Right-edge page progress rail with one dot per section (desktop). Dots are skip links. */
export function ProgressRail({ sections, hideOn = [] }: { sections: { id: string; label: string }[]; hideOn?: string[] }) {
  const { scrollYProgress } = useScroll();
  const [active, setActive] = useState(0);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      const y = window.innerHeight * 0.4;
      let idx = 0;
      sections.forEach((s, i) => {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= y) idx = i;
      });
      setActive(idx);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(run); };
    run();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); };
  }, [sections]);
  // Fade the rail out while the closing sections (final CTA, crossing ribbons, footer) are on screen.
  const hideKey = hideOn.join(',');
  useEffect(() => {
    if (!hideKey) return;
    const els = hideKey.split(',').map((s) => document.querySelector(s)).filter(Boolean) as Element[];
    if (!els.length) return;
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      setHidden(seen.size > 0);
    });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [hideKey]);
  return (
    <nav className={`kit-rail ${hidden ? 'is-hidden' : ''}`} aria-label="Page sections">
      <span className="kit-rail-track" aria-hidden><motion.i style={{ scaleY: scrollYProgress }} /></span>
      <ol>
        {sections.map((s, i) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className={i === active ? 'is-active' : ''} aria-current={i === active ? 'true' : undefined}>
              <span className="kit-rail-dot" aria-hidden />
              <span className="kit-rail-label">{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ------------------------------------------------------------------ useMediaQuery */
export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

/* ------------------------------------------------------------------ LandIn */
/** True once the surrounding LandIn card has landed (+300ms). Outside a LandIn it is always true. */
const LandedContext = createContext(true);
export const useLanded = () => useContext(LandedContext);

export type LandFrom = 'left' | 'right' | 'top' | 'bottom';
const LAND_OFFSET: Record<LandFrom, { x: number; y: number; rotate: number }> = {
  left: { x: -72, y: 0, rotate: -2 },
  right: { x: 72, y: 0, rotate: 2 },
  top: { x: 0, y: -56, rotate: -1.5 },
  bottom: { x: 0, y: 64, rotate: 1.5 },
};

/**
 * Card entrance that "lands" from a side: transform + opacity spring (slight overshoot),
 * triggered once at 20% in view, 110ms stagger per `index`. Mobile uses y only (no x, so no
 * horizontal overflow). Optional `drift` adds a scroll-linked parallax of up to ±drift px after
 * landing. Reduced motion renders the final state with no movement.
 */
export function LandIn({
  children,
  from = 'bottom',
  index = 0,
  delay = 0,
  tilt,
  drift = 0,
  className,
  style,
  as = 'div',
  onLanded,
}: {
  children: ReactNode;
  from?: LandFrom;
  index?: number;
  delay?: number;
  /** Override the starting rotation in degrees. */
  tilt?: number;
  /** Max scroll-linked parallax in px after landing (0 = off, max 24). */
  drift?: number;
  className?: string;
  style?: CSSProperties;
  as?: 'div' | 'li' | 'article';
  onLanded?: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const mobile = useMediaQuery('(max-width: 767px)');
  const ref = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const landTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(landTimer.current), []);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const d = Math.min(24, drift);
  const driftY = useTransform(scrollYProgress, [0, 1], [d, -d]);
  const o = LAND_OFFSET[from];
  const start = mobile
    ? { x: 0, y: from === 'top' ? -40 : 48, rotate: 0 }
    : { x: o.x, y: o.y, rotate: tilt ?? o.rotate };
  const Outer = (as === 'li' ? motion.li : as === 'article' ? motion.article : motion.div) as typeof motion.div;

  if (reduced) {
    const Static = as as ElementType;
    return <Static className={className} style={style}>{children}</Static>;
  }
  const wait = delay + index * 0.11;
  return (
    <Outer ref={ref} className={className} style={{ ...style, ...(d ? { y: driftY } : null) } as MotionStyle}>
      <motion.div
        className="kit-land"
        initial={{ opacity: 0, scale: 0.96, ...start }}
        whileInView={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{
          type: 'spring',
          stiffness: 120,
          damping: 16,
          mass: 1,
          delay: wait,
          opacity: { duration: 0.35, delay: wait },
        }}
        onViewportEnter={() => {
          if (landed) return;
          // Inner graphics start once the spring has mostly settled, plus ~300ms.
          landTimer.current = window.setTimeout(() => {
            setLanded(true);
            onLanded?.();
          }, wait * 1000 + 300);
        }}
      >
        <LandedContext.Provider value={landed}>{children}</LandedContext.Provider>
      </motion.div>
    </Outer>
  );
}
