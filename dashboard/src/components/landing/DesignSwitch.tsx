import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './design-switch.css';

/** Earlier designs are self-contained bundles built from git history (see scripts/build-legacy-designs.mjs). */
const LEGACY = [
  { label: 'Dark v2', href: '/designs/dark-v2/index.html' },
  { label: 'Dark v1', href: '/designs/dark-v1/index.html' },
  { label: 'Original', href: '/designs/original/index.html' },
];

/** Collapsed by default so it never covers page content; opens on click and closes on Escape or outside click. */
export function DesignSwitch({ current }: { current: 'new' | 'classic' | 'cinematic' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const link = (to: string, label: string, id: typeof current) => (
    <Link to={to} className={current === id ? 'is-active' : undefined} aria-current={current === id ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>
  );

  return (
    <nav ref={ref} className={`design-switch${open ? ' is-open' : ''}`} aria-label="Landing design">
      <button type="button" className="design-switch-toggle" aria-expanded={open} aria-label="Switch landing design" onClick={() => setOpen((v) => !v)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="2" /><rect x="14" y="3" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="2" /><rect x="3" y="14" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="2" /><rect x="14" y="14" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open && (
        <div className="design-switch-menu">
          {link('/', 'New', 'new')}
          {link('/cinematic', 'Cinematic', 'cinematic')}
          {link('/classic', 'Classic', 'classic')}
          {LEGACY.map((d) => <a key={d.href} href={d.href}>{d.label}</a>)}
        </div>
      )}
    </nav>
  );
}
