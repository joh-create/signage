import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, Eye, EyeOff, Lock } from 'lucide-react';
import { BRAND, BRAND_TAGLINE } from './common';
import { SiteLogo } from './landing/SiteNav';
import '../design-tokens.css';
import '../auth.css';

const POINTS = ['Every ad reviewed before it airs', 'Choose screens, dates and hours', 'Proof of play for every play'];

/** Split-screen auth layout: sticky dark violet brand panel (44% at lg+) + off-white form side (56%). */
export function AuthShell({ children, wide, align = 'center' }: { children: ReactNode; wide?: boolean; align?: 'center' | 'top' }) {
  return (
    <div className="auth auth-split">
      <aside className="auth-aside" aria-hidden="true">
        <div className="auth-aside-top">
          <SiteLogo />
        </div>
        <div className="auth-aside-body">
          <h2>Your brand, on the screens your customers <em>see</em>.</h2>
          <p>Upload an ad, we approve it, and it plays across our network. You track every play.</p>
          <ul className="auth-points">
            {POINTS.map((p, i) => (
              <li key={p} style={{ ['--i' as string]: i }}>
                <span className="auth-check"><Check size={15} strokeWidth={2.5} /></span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="auth-foot">© {new Date().getFullYear()} {BRAND} · {BRAND_TAGLINE}</div>
      </aside>
      <main className={`auth-main ${align === 'top' ? 'is-top' : ''}`}>
        <div className="auth-mobile-brand">
          <SiteLogo tagline={false} />
        </div>
        <div className={`auth-panel ${wide ? 'wide' : ''}`}>
          {children}
        </div>
      </main>
    </div>
  );
}

/** Password input with 18px lock icon and 44px accessible show/hide toggle; forwards ref for invalid focus. */
export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInput({ className = '', ...props }, ref) {
    const [show, setShow] = useState(false);
    return (
      <span className="input-affix input-lead">
        <Lock size={18} className="input-lead-icon" aria-hidden />
        <input ref={ref} {...props} className={`input ${className}`.trim()} type={show ? 'text' : 'password'} />
        <button
          type="button"
          className="icon-btn affix-btn"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </span>
    );
  },
);
