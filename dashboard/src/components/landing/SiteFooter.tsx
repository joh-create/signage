import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp, Check, Facebook, Instagram, Linkedin, Mail, MapPin, Phone } from 'lucide-react';
import { BRAND } from '../common';
import { SiteLogo } from './SiteNav';
import { CONTACT, LEGAL, NAV_LINKS, SOCIAL } from './site';
import { getLenis } from './kit';

const MARQUEE = 'Put your brand on the screens your customers see';

/** Dark structured footer: brand + 3 link columns + newsletter, giant clipped wordmark, bottom bar. */
export function SiteFooter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'error' | 'done'>('idle');
  const emailId = useId();
  const errId = useId();

  // TODO(content): no newsletter endpoint exists yet; this only validates and confirms locally.
  const subscribe = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setState('error'); return; }
    setState('done');
    setEmail('');
  };

  return (
    <footer className="lp-footer elb-dark">
      {/* Subtle cropped ELB watermark in the top band behind the ribbons */}
      <div className="ft-top-mark" aria-hidden="true">{BRAND}</div>

      {/* Crossing X marquee ribbons inside compact top band */}
      <div className="ft-ribbons" aria-hidden="true">
        <div className="ft-ribbon ft-ribbon-a">
          <div className="ft-ribbon-track ft-ribbon-left">
            {[0, 1, 2, 3].map((k) => (
              <span key={k} className="ft-ribbon-item">
                {MARQUEE}<span className="ft-ribbon-star">✦</span>
              </span>
            ))}
          </div>
        </div>
        <div className="ft-ribbon ft-ribbon-b">
          <div className="ft-ribbon-track ft-ribbon-right">
            {[0, 1, 2, 3].map((k) => (
              <span key={k} className="ft-ribbon-item">
                {MARQUEE}<span className="ft-ribbon-star">✦</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="lp-container ft-body-wrap">
        <div className="ft-grid">
          <div className="ft-brand">
            <SiteLogo tagline={false} />
            <p className="ft-tagline">Your brand, on the screens your customers <em>see.</em></p>
            <p className="ft-desc">
              {BRAND} puts your photo and video ads on TV screens in busy, real-world places. Every ad is reviewed before it airs, and every play is logged.
            </p>
            <span className="ft-status lp-mono"><span className="lp-live-dot" aria-hidden /> All systems live</span>
          </div>

          <nav aria-labelledby="ft-product">
            <h2 id="ft-product" className="lp-label">Product</h2>
            <ul>{NAV_LINKS.map((l) => <li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul>
          </nav>

          <nav aria-labelledby="ft-account">
            <h2 id="ft-account" className="lp-label">Account</h2>
            <ul>
              <li><Link to="/login">Client login</Link></li>
              <li><Link to="/register">Register</Link></li>
            </ul>
          </nav>

          <div id="contact" tabIndex={-1} className="ft-contact-col">
            <h2 id="ft-contact" className="lp-label">Contact</h2>
            <ul className="ft-contact" aria-labelledby="ft-contact">
              <li><Mail size={16} aria-hidden /><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></li>
              <li><Phone size={16} aria-hidden /><a href={CONTACT.phoneHref}>{CONTACT.phone}</a></li>
              <li><MapPin size={16} aria-hidden /><span>{CONTACT.location}</span></li>
            </ul>
          </div>

          <form className="ft-news" onSubmit={subscribe} noValidate>
            <h2 className="lp-label">Newsletter</h2>
            <p>New screens and locations, once a month.</p>
            <div className="ft-news-form">
            <label htmlFor={emailId} className="ft-news-label">Email address</label>
            <div className={`ft-news-field ${state === 'error' ? 'is-error' : ''}`}>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                placeholder="you@business.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (state !== 'idle') setState('idle'); }}
                aria-invalid={state === 'error'}
                aria-describedby={state === 'error' ? errId : undefined}
              />
              <button type="submit" className="lp-icon-btn" aria-label="Subscribe">
                {state === 'done' ? <Check size={18} aria-hidden /> : <ArrowRight size={18} aria-hidden />}
              </button>
            </div>
            <p className="ft-news-msg" role="status">
              {state === 'error' && <span id={errId} className="is-error">Enter a valid email, like you@business.com</span>}
              {state === 'done' && <span className="is-ok">Thanks! You’re on the list.</span>}
            </p>
            </div>
          </form>
        </div>

        <div className="ft-diag-rule" aria-hidden="true" />

        <div className="ft-bottom">
          <p className="lp-mono">© 2026 {BRAND}</p>
          <a
            href="#top"
            className="ft-top lp-mono"
            onClick={(e) => {
              const lenis = getLenis();
              if (!lenis) return;
              e.preventDefault();
              lenis.scrollTo(0);
              document.getElementById('top')?.focus({ preventScroll: true });
            }}
          >
            Back to top <ArrowUp size={14} aria-hidden />
          </a>
          <ul className="ft-legal">
            <li><a href={LEGAL.privacy}>Privacy</a></li>
            <li><a href={LEGAL.terms}>Terms</a></li>
          </ul>
          <ul className="ft-social" aria-label="Social media">
            <li><a href={SOCIAL.instagram} className="lp-icon-btn" aria-label={`${BRAND} on Instagram`}><Instagram size={18} aria-hidden /></a></li>
            <li><a href={SOCIAL.linkedin} className="lp-icon-btn" aria-label={`${BRAND} on LinkedIn`}><Linkedin size={18} aria-hidden /></a></li>
            <li><a href={SOCIAL.facebook} className="lp-icon-btn" aria-label={`${BRAND} on Facebook`}><Facebook size={18} aria-hidden /></a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
