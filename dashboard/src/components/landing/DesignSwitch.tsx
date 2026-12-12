import { Link } from 'react-router-dom';
import './design-switch.css';

/** Earlier designs are self-contained bundles built from git history (see scripts/build-legacy-designs.mjs). */
const LEGACY = [
  { label: 'Cinematic', href: '/designs/cinematic/index.html' },
  { label: 'Dark v2', href: '/designs/dark-v2/index.html' },
  { label: 'Dark v1', href: '/designs/dark-v1/index.html' },
  { label: 'Original', href: '/designs/original/index.html' },
];

/** Small floating switch that lets visitors compare the landing designs. */
export function DesignSwitch({ current }: { current: 'new' | 'classic' }) {
  return (
    <nav className="design-switch" aria-label="Landing design">
      <span className="design-switch-label">Design</span>
      <Link to="/" className={current === 'new' ? 'is-active' : undefined} aria-current={current === 'new' ? 'page' : undefined}>New</Link>
      <Link to="/classic" className={current === 'classic' ? 'is-active' : undefined} aria-current={current === 'classic' ? 'page' : undefined}>Classic</Link>
      {LEGACY.map((d) => <a key={d.href} href={d.href}>{d.label}</a>)}
    </nav>
  );
}
