import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MonitorPlay } from 'lucide-react';
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
} from 'framer-motion';
import { BRAND, BRAND_TAGLINE } from '../common';
import { NAV_LINKS } from './site';
import { useDesktopPointer, usePrefersReducedMotion } from './motion';

/** Custom screen + play icon matching Lucide MonitorPlay so the inner play triangle can pulse independently. */
function LogoScreenGlyph({ animated = false }: { animated?: boolean }) {
  if (!animated) return <MonitorPlay size={18} strokeWidth={2} />;
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 17v4" />
      <path d="M8 21h8" />
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path
        className="lp-logo-play-tri"
        d="M10 7.75a.75.75 0 0 1 1.142-.638l3.664 2.249a.75.75 0 0 1 0 1.278l-3.664 2.25a.75.75 0 0 1-1.142-.64z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

/** Public logo: compact icon + serif wordmark, mono tagline (hidden below lg). */
export function SiteLogo({ tagline = true, interactive = false }: { tagline?: boolean; interactive?: boolean }) {
  return (
    <Link to="/" className={`lp-logo-mark ${interactive ? 'is-interactive' : ''}`} aria-label={`${BRAND} home`}>
      <span className="lp-logo-icon" aria-hidden>
        <LogoScreenGlyph animated={interactive} />
        {interactive && <span className="lp-logo-dot-pulse" />}
      </span>
      <span className="lp-logo-word">{BRAND}</span>
      {tagline && <span className="lp-logo-tag" aria-hidden>{BRAND_TAGLINE}</span>}
    </Link>
  );
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/**
 * Fixed public navbar. Light frosted glass at every scroll position (never flips light/dark);
 * shrinks 88px -> 68px and intensifies blur/border after 24px scroll, with animated gradient
 * hairline and per-section accent scroll-progress bar.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>('');
  const [hovered, setHovered] = useState<string | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const regRef = useRef<HTMLDivElement>(null);

  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();
  const { scrollYProgress } = useScroll();

  // Magnetic pull on Register button (up to 6px toward nearby cursor on desktop).
  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const smoothMagX = useSpring(magX, { stiffness: 320, damping: 24, mass: 0.5 });
  const smoothMagY = useSpring(magY, { stiffness: 320, damping: 24, mass: 0.5 });

  useEffect(() => {
    if (!desktopPointer || reduced) {
      magX.set(0);
      magY.set(0);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const el = regRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const radius = 92;
      if (dist < radius && dist > 0.1) {
        const pull = (1 - dist / radius) * 6;
        magX.set((dx / dist) * pull);
        magY.set((dy / dist) * pull);
      } else {
        magX.set(0);
        magY.set(0);
      }
    };
    const onLeave = () => {
      magX.set(0);
      magY.set(0);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [desktopPointer, reduced, magX, magY]);

  useEffect(() => {
    const sections = NAV_LINKS.map((l) => ({
      href: l.href,
      el: document.querySelector<HTMLElement>(l.href),
    })).filter((s): s is { href: string; el: HTMLElement } => Boolean(s.el));

    const updateOnScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      if (y < 220) {
        setActive('');
        return;
      }
      const triggerY = window.innerHeight * 0.36;
      let current = '';
      for (const s of sections) {
        if (s.el.getBoundingClientRect().top <= triggerY) {
          current = s.href;
        }
      }
      setActive(current);
    };

    updateOnScroll();
    window.addEventListener('scroll', updateOnScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateOnScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const items = Array.from(drawerRef.current.querySelectorAll<HTMLElement>('a, button'));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const close = () => setOpen(false);
  const pillTarget = hovered ?? active;
  const activeItem = NAV_LINKS.find((l) => l.href === active);
  const activeAccent = activeItem?.accent ?? '#7C3AED';

  return (
    <MotionConfig reducedMotion="user">
      <motion.header
        className={`lp-nav ${scrolled || open ? 'is-scrolled' : ''}`}
        style={{ ['--nav-accent' as string]: activeAccent }}
        initial={reduced ? false : { y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
      >
        <div className="lp-nav-inner">
          <motion.div
            className="lp-nav-logo-wrap"
            initial={reduced ? false : { y: -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25, delay: reduced ? 0 : 0.05, ease: EASE_OUT }}
          >
            <SiteLogo interactive />
          </motion.div>

          <LayoutGroup id="lp-nav">
            <motion.nav
              className="lp-nav-links"
              aria-label="Main"
              onMouseLeave={() => setHovered(null)}
              initial={reduced ? false : { y: -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.25, delay: reduced ? 0 : 0.1, ease: EASE_OUT }}
            >
              {NAV_LINKS.map((l) => {
                const isActive = active === l.href;
                const showPill = pillTarget === l.href;
                const linkStyle = {
                  ['--link-accent' as string]: l.accent,
                  ['--link-accent-dark' as string]: l.accentDark,
                  ['--link-accent-bg' as string]: l.accentBg,
                  ['--link-accent-border' as string]: l.accentBorder,
                } as CSSProperties;

                return (
                  <a
                    key={l.href}
                    href={l.href}
                    style={linkStyle}
                    className={`${isActive ? 'is-active' : ''} ${showPill ? 'is-pill' : ''}`.trim()}
                    aria-current={isActive ? 'location' : undefined}
                    onMouseEnter={() => setHovered(l.href)}
                    onFocus={() => setHovered(l.href)}
                    onBlur={() => setHovered(null)}
                    onClick={() => setActive(l.href)}
                  >
                    {showPill && (
                      <motion.span
                        layoutId="lp-nav-pill"
                        className="lp-nav-pill"
                        style={{
                          backgroundColor: l.accentBg,
                          borderColor: l.accentBorder,
                        }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 400, damping: 30 }
                        }
                        aria-hidden="true"
                      >
                        <span
                          className="lp-nav-pill-dot"
                          style={{
                            backgroundColor: l.accent,
                            boxShadow: `0 0 8px ${l.accent}`,
                          }}
                        />
                      </motion.span>
                    )}
                    <span className="lp-nav-link-text">{l.label}</span>
                  </a>
                );
              })}
            </motion.nav>
          </LayoutGroup>

          <motion.div
            className="lp-nav-actions"
            initial={reduced ? false : { y: -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25, delay: reduced ? 0 : 0.15, ease: EASE_OUT }}
          >
            <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-sm lp-hide-md lp-nav-login">
              Client login
            </Link>
            <motion.div
              ref={regRef}
              className="lp-nav-reg-wrap lp-hide-sm"
              style={desktopPointer && !reduced ? { x: smoothMagX, y: smoothMagY } : undefined}
            >
              <Link to="/register" className="lp-btn lp-btn-primary lp-btn-sm lp-nav-reg lp-btn-arrow">
                <span className="lp-btn-shimmer" aria-hidden />
                <span>Register</span>
                <ArrowRight size={15} aria-hidden />
              </Link>
            </motion.div>
            <button
              ref={toggleRef}
              type="button"
              className={`lp-icon-btn lp-menu-btn ${open ? 'is-open' : ''}`}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="lp-drawer"
              onClick={() => setOpen((o) => !o)}
            >
              <span className="lp-burger" aria-hidden>
                <span className="lp-burger-line lp-burger-1" />
                <span className="lp-burger-line lp-burger-2" />
                <span className="lp-burger-line lp-burger-3" />
              </span>
            </button>
          </motion.div>
        </div>

        {/* Animated gradient hairline + active-accent scroll-progress bar */}
        <span className="lp-nav-hairline" aria-hidden="true" />
        <motion.span
          className="lp-nav-progress"
          style={{
            scaleX: scrollYProgress,
            backgroundColor: activeAccent,
            boxShadow: `0 0 8px ${activeAccent}88`,
          }}
          aria-hidden="true"
        />

        <AnimatePresence>
          {open && (
            <motion.div
              id="lp-drawer"
              ref={drawerRef}
              className="lp-drawer elb-dark is-open"
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              initial={reduced ? false : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
            >
              <nav aria-label="Mobile">
                {NAV_LINKS.map((l, i) => (
                  <motion.a
                    key={l.href}
                    href={l.href}
                    onClick={close}
                    initial={reduced ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: reduced ? 0 : i * 0.05, ease: EASE_OUT }}
                  >
                    <span className="lp-drawer-n" aria-hidden>0{i + 1}</span>
                    <span className="lp-drawer-label">{l.label}</span>
                    <span
                      className="lp-drawer-dot"
                      style={{ backgroundColor: l.accent, boxShadow: `0 0 10px ${l.accent}` }}
                      aria-hidden="true"
                    />
                  </motion.a>
                ))}
              </nav>
              <motion.div
                className="lp-drawer-actions"
                initial={reduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: reduced ? 0 : 0.2, ease: EASE_OUT }}
              >
                <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-lg lp-btn-block" onClick={close}>
                  Client login
                </Link>
                <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-block lp-btn-arrow lp-nav-reg" onClick={close}>
                  Register <ArrowRight size={18} aria-hidden />
                </Link>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>
    </MotionConfig>
  );
}
