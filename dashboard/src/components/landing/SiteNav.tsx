import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, MonitorPlay, X } from 'lucide-react';
import { BRAND, BRAND_TAGLINE } from '../common';
import { NAV_LINKS } from './site';

/** Public logo: compact icon + serif wordmark, mono tagline (hidden below lg). */
export function SiteLogo({ tagline = true }: { tagline?: boolean }) {
  return (
    <Link to="/" className="lp-logo-mark" aria-label={`${BRAND} home`}>
      <span className="lp-logo-icon" aria-hidden><MonitorPlay size={18} strokeWidth={2} /></span>
      <span className="lp-logo-word">{BRAND}</span>
      {tagline && <span className="lp-logo-tag" aria-hidden>{BRAND_TAGLINE}</span>}
    </Link>
  );
}

/**
 * Fixed public navbar. Transparent over the dark hero, dark blurred glass with a hairline border
 * after 24px of scroll (one direction only, never flips between light and dark).
 * Active link follows the section in view. Under 1024px: full-height drawer with focus trap,
 * Esc to close and body scroll lock.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>('');
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Active-section highlight: the section crossing the upper third of the viewport wins.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const sections = NAV_LINKS.map((l) => document.querySelector<HTMLElement>(l.href)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(`#${e.target.id}`);
      },
      { rootMargin: '-35% 0px -60% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    const onTop = () => { if (window.scrollY < 200) setActive(''); };
    window.addEventListener('scroll', onTop, { passive: true });
    return () => { io.disconnect(); window.removeEventListener('scroll', onTop); };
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
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    const onResize = () => { if (window.innerWidth >= 1024) setOpen(false); };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className={`lp-nav ${scrolled || open ? 'is-scrolled' : ''}`}>
      <div className="lp-nav-inner">
        <SiteLogo />
        <nav className="lp-nav-links" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className={active === l.href ? 'is-active' : ''} aria-current={active === l.href ? 'location' : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="lp-nav-actions">
          <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-sm lp-hide-md">Client login</Link>
          <Link to="/register" className="lp-btn lp-btn-primary lp-btn-sm lp-hide-sm">Register</Link>
          <button
            ref={toggleRef}
            type="button"
            className="lp-icon-btn lp-menu-btn"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="lp-drawer"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
      </div>

      <div
        id="lp-drawer"
        ref={drawerRef}
        className={`lp-drawer elb-dark ${open ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!open}
      >
        <nav aria-label="Mobile">
          {NAV_LINKS.map((l, i) => (
            <a key={l.href} href={l.href} onClick={close} style={{ animationDelay: `${i * 40}ms` }}>
              <span className="lp-drawer-n" aria-hidden>0{i + 1}</span>{l.label}
            </a>
          ))}
        </nav>
        <div className="lp-drawer-actions">
          <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-lg lp-btn-block" onClick={close}>Client login</Link>
          <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-block" onClick={close}>
            Register <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}
