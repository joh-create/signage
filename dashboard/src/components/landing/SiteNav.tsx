import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, ChevronDown, FileText, Mail, MapPin, MonitorPlay, Phone, ShieldCheck, Sparkles } from 'lucide-react';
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
import { CONTACT, NAV_LINKS, PRODUCT_ACCENT, PRODUCT_LINKS, PRODUCT_SECTIONS, type NavLinkItem } from './site';
import { getLenis } from './kit';
import { useDesktopPointer, usePrefersReducedMotion } from './motion';

/** Custom screen + play icon matching Lucide MonitorPlay so the inner play triangle can pulse independently. */
function LogoScreenGlyph({ animated = false }: { animated?: boolean }) {
  if (!animated) return <MonitorPlay size={18} strokeWidth={2} />;
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

/** Public logo: compact icon + wordmark, mono tagline (hidden in the pill nav). */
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
const PRODUCT_ICONS = { sparkles: Sparkles, chart: BarChart3, shield: ShieldCheck, file: FileText } as const;

const accentVars = (l: NavLinkItem) =>
  ({
    ['--link-accent' as string]: l.accent,
    ['--link-accent-dark' as string]: l.accentDark,
    ['--link-accent-bg' as string]: l.accentBg,
    ['--link-accent-border' as string]: l.accentBorder,
  }) as CSSProperties;

function NavPill({ item, reduced }: { item: NavLinkItem; reduced: boolean }) {
  return (
    <motion.span
      layoutId="lp-nav-pill"
      className="lp-nav-pill"
      style={{ backgroundColor: item.accentBg, borderColor: item.accentBorder }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }}
      aria-hidden="true"
    >
      <span className="lp-nav-pill-dot" style={{ backgroundColor: item.accent, boxShadow: `0 0 8px ${item.accent}` }} />
    </motion.span>
  );
}

/**
 * Product mega-menu: opens on hover (desktop pointer) or click, closes on outside click / Esc,
 * arrow keys move between items. Trigger carries aria-expanded + aria-haspopup.
 */
function ProductMenu({
  active,
  showPill,
  reduced,
  onHover,
}: {
  active: boolean;
  showPill: boolean;
  reduced: boolean;
  onHover: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number>();
  const menuId = useId();

  const items = () => Array.from(wrapRef.current?.querySelectorAll<HTMLAnchorElement>('.lp-mega a') ?? []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const enter = () => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
    onHover(true);
  };
  const leave = () => {
    closeTimer.current = window.setTimeout(() => setOpen(false), 140);
    onHover(false);
  };

  const onTriggerKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => items()[0]?.focus());
    }
  };
  const onMenuKey = (e: ReactKeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      list[(i + 1) % list.length]?.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (i <= 0) btnRef.current?.focus();
      else list[i - 1]?.focus();
    } else if (e.key === 'Tab' && !e.shiftKey && i === list.length - 1) {
      setOpen(false);
    }
  };

  return (
    <div className="lp-nav-product" ref={wrapRef} onMouseEnter={enter} onMouseLeave={leave} style={accentVars(PRODUCT_ACCENT)}>
      <button
        ref={btnRef}
        type="button"
        className={`lp-nav-trigger ${active ? 'is-active' : ''} ${showPill ? 'is-pill' : ''} ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKey}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
      >
        {showPill && <NavPill item={PRODUCT_ACCENT} reduced={reduced} />}
        <span className="lp-nav-link-text">Product</span>
        <ChevronDown size={15} className="lp-nav-chev" aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            className="lp-mega"
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            onKeyDown={onMenuKey}
          >
            <ul>
              {PRODUCT_LINKS.map((p) => {
                const Icon = PRODUCT_ICONS[p.icon];
                return (
                  <li key={p.label}>
                    <a href={p.href} onClick={() => setOpen(false)}>
                      <span className="lp-mega-icon" aria-hidden><Icon size={18} /></span>
                      <span className="lp-mega-text">
                        <b>{p.label}</b>
                        <small>{p.desc}</small>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Fixed floating pill nav. Same solid white surface on every section, never hides on scroll;
 * shrinks 64 → 56px after 24px of scroll. Scroll-progress hairline sits inside the pill bottom.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [productOpenMobile, setProductOpenMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>('');
  const [hovered, setHovered] = useState<string | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const regRef = useRef<HTMLDivElement>(null);

  const reduced = usePrefersReducedMotion();
  const desktopPointer = useDesktopPointer();
  const { scrollYProgress } = useScroll();

  // Magnetic pull on Register button (up to 6px toward a nearby cursor on desktop).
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
    // The button's centre is cached (the nav is fixed, so it only changes on resize); pointer moves then cost
    // plain arithmetic instead of a layout read, and nothing is written while the pointer is far away.
    const radius = 92;
    let cx = 0, cy = 0, ready = false, pulled = false;
    const measure = () => {
      const el = regRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      ready = true;
    };
    const onMove = (e: PointerEvent) => {
      if (!ready) measure();
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) {
        if (pulled) { pulled = false; magX.set(0); magY.set(0); }
        return;
      }
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0.1) {
        const pull = (1 - dist / radius) * 6;
        pulled = true;
        magX.set((dx / dist) * pull);
        magY.set((dy / dist) * pull);
      } else if (pulled) {
        pulled = false;
        magX.set(0);
        magY.set(0);
      }
    };
    const invalidate = () => { ready = false; };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', invalidate, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', invalidate);
    };
  }, [desktopPointer, reduced, magX, magY]);

  // Active section: the last tracked section whose top has passed 36% of the viewport.
  useEffect(() => {
    const hrefs = [...NAV_LINKS.map((l) => l.href), ...PRODUCT_SECTIONS];
    // Section tops are cached in document coordinates and re-measured only when the page size changes, so the
    // scroll handler does no layout reads. It runs at most once per frame.
    let tops: { href: string; top: number }[] = [];
    const measure = () => {
      const y = window.scrollY;
      tops = hrefs.flatMap((h) => {
        const el = document.querySelector<HTMLElement>(h);
        return el ? [{ href: h, top: el.getBoundingClientRect().top + y }] : [];
      });
    };
    let raf = 0;
    const run = () => {
      raf = 0;
      const y = window.scrollY;
      setScrolled(y > 24);
      if (y < 220) {
        setActive('');
        return;
      }
      const triggerY = y + window.innerHeight * 0.36;
      let current = '';
      let best = -Infinity;
      for (const t of tops) {
        if (t.top <= triggerY && t.top > best) {
          best = t.top;
          current = t.href;
        }
      }
      setActive(PRODUCT_SECTIONS.includes(current) ? PRODUCT_ACCENT.href : current);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(run); };
    const remeasure = () => { measure(); onScroll(); };
    measure();
    run();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    ro?.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', remeasure, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', remeasure);
    };
  }, []);

  // Mobile menu: scroll lock, Lenis stop, focus trap, Esc.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    getLenis()?.stop();
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const items = [
          ...(toggleRef.current ? [toggleRef.current] : []),
          ...Array.from(drawerRef.current.querySelectorAll<HTMLElement>('a, button')),
        ];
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
      getLenis()?.start();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setProductOpenMobile(false);
  };
  const pillTarget = hovered ?? active;
  const activeItem = active === PRODUCT_ACCENT.href ? PRODUCT_ACCENT : NAV_LINKS.find((l) => l.href === active);
  const activeAccent = activeItem?.accent ?? '#7C3AED';

  // Mobile menu order: Product (accordion) first, then the plain links.
  const drawerLinks = NAV_LINKS;

  return (
    <MotionConfig reducedMotion="user">
      <motion.header
        className={`lp-nav ${scrolled || open ? 'is-scrolled' : ''}`}
        style={{ ['--nav-accent' as string]: activeAccent }}
        initial={reduced ? false : { y: -90, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.45, ease: EASE_OUT }}
      >
        <div className="lp-nav-inner">
          <div className="lp-nav-logo-wrap">
            <SiteLogo interactive />
          </div>

          <LayoutGroup id="lp-nav">
            <nav className="lp-nav-links" aria-label="Main" onMouseLeave={() => setHovered(null)}>
              <ProductMenu
                active={active === PRODUCT_ACCENT.href}
                showPill={pillTarget === PRODUCT_ACCENT.href}
                reduced={reduced}
                onHover={(on) => setHovered(on ? PRODUCT_ACCENT.href : null)}
              />
              {NAV_LINKS.map((l) => {
                const isActive = active === l.href;
                const showPill = pillTarget === l.href;
                return (
                  <a
                    key={l.href}
                    href={l.href}
                    style={accentVars(l)}
                    className={`${isActive ? 'is-active' : ''} ${showPill ? 'is-pill' : ''}`.trim()}
                    aria-current={isActive ? 'location' : undefined}
                    onMouseEnter={() => setHovered(l.href)}
                    onFocus={() => setHovered(l.href)}
                    onBlur={() => setHovered(null)}
                    onClick={() => setActive(l.href)}
                  >
                    {showPill && <NavPill item={l} reduced={reduced} />}
                    <span className="lp-nav-link-text">{l.label}</span>
                  </a>
                );
              })}
            </nav>
          </LayoutGroup>

          <div className="lp-nav-actions">
            <Link to="/login" className="lp-nav-login lp-hide-md">Client login</Link>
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
          </div>
        </div>

        <span className="lp-nav-progress-track" aria-hidden="true">
          <motion.span
            className="lp-nav-progress"
            style={{ scaleX: scrollYProgress, backgroundColor: activeAccent }}
          />
        </span>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="lp-drawer"
            ref={drawerRef}
            className="lp-drawer elb-dark is-open"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={reduced ? false : { opacity: 0, clipPath: 'inset(0 0 100% 0 round 0 0 32px 32px)' }}
            animate={{ opacity: 1, clipPath: 'inset(0 0 0% 0 round 0 0 0px 0px)' }}
            exit={reduced ? undefined : { opacity: 0, clipPath: 'inset(0 0 100% 0 round 0 0 32px 32px)' }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
          >
            <nav aria-label="Mobile">
              <motion.div
                className="lp-drawer-group"
                initial={reduced ? false : { opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: reduced ? 0 : 0.08, ease: EASE_OUT }}
              >
                <button
                  type="button"
                  className="lp-drawer-link lp-drawer-acc"
                  aria-expanded={productOpenMobile}
                  aria-controls="lp-drawer-product"
                  onClick={() => setProductOpenMobile((o) => !o)}
                >
                  <span className="lp-drawer-n" aria-hidden>01</span>
                  <span className="lp-drawer-label">Product</span>
                  <ChevronDown size={26} className="lp-drawer-chev" aria-hidden />
                </button>
                <AnimatePresence initial={false}>
                  {productOpenMobile && (
                    <motion.ul
                      id="lp-drawer-product"
                      className="lp-drawer-sub"
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                    >
                      {PRODUCT_LINKS.map((p) => {
                        const Icon = PRODUCT_ICONS[p.icon];
                        return (
                          <li key={p.label}>
                            <a href={p.href} onClick={close}>
                              <Icon size={18} aria-hidden />
                              {p.label}
                            </a>
                          </li>
                        );
                      })}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </motion.div>
              {drawerLinks.map((l, i) => (
                <motion.a
                  key={l.href}
                  href={l.href}
                  className="lp-drawer-link"
                  onClick={close}
                  initial={reduced ? false : { opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: reduced ? 0 : 0.15 + i * 0.07, ease: EASE_OUT }}
                >
                  <span className="lp-drawer-n" aria-hidden>0{i + 2}</span>
                  <span className="lp-drawer-label">{l.label}</span>
                  <span className="lp-drawer-dot" style={{ backgroundColor: l.accent, boxShadow: `0 0 10px ${l.accent}` }} aria-hidden="true" />
                </motion.a>
              ))}
            </nav>
            <motion.div
              className="lp-drawer-actions"
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: reduced ? 0 : 0.42, ease: EASE_OUT }}
            >
              <ul className="lp-drawer-contact">
                <li><Mail size={15} aria-hidden /><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></li>
                <li><Phone size={15} aria-hidden /><a href={CONTACT.phoneHref}>{CONTACT.phone}</a></li>
                <li><MapPin size={15} aria-hidden /><span>{CONTACT.location}</span></li>
              </ul>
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
    </MotionConfig>
  );
}
