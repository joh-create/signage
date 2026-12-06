import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL } from '../api';

/** Brand shown on the public site. Change here to rename. */
const BRAND = 'ELB';
const BRAND_TAGLINE = 'Digital screen advertising';

interface Stats { screens: number; locations: number; cities: number }

const STEPS = [
  { n: '1', title: 'Register & upload', text: 'Create your account. Once approved, upload a photo or video and choose the screens and dates you want.' },
  { n: '2', title: 'We review it', text: 'Our team checks every ad before it goes live, so it looks right on the big screen.' },
  { n: '3', title: 'It plays, you track it', text: 'Your ad runs on screen and every play is logged. See plays by day, screen and location.' },
];

const FEATURES = [
  { icon: '▭', title: 'Screens where people are', text: 'Your brand on TVs in real, busy locations, in front of customers who are ready to buy.' },
  { icon: '✓', title: 'Approved before it airs', text: 'Every ad is reviewed by our team. You can follow its status from upload to live.' },
  { icon: '▤', title: 'Proof of play', text: 'Every play is recorded by the screen. Download reports any time, by day, ad or screen.' },
  { icon: '#', title: 'A reference for every ad', text: 'Each ad gets its own reference code, so campaigns, creatives and invoices always match.' },
];

const SLIDES = [
  { kicker: 'Grand opening', title: 'Flat 30% off', tone: 'slide-a' },
  { kicker: 'Now serving', title: 'Fresh every day', tone: 'slide-b' },
  { kicker: 'This weekend', title: 'Festive sale', tone: 'slide-c' },
];

/** Public home page; the "Client login" button leads to the sign-in page. */
export function LandingPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${BRAND} · ${BRAND_TAGLINE}`;
    fetch(`${API_URL}/public/stats`).then((r) => (r.ok ? r.json() : null)).then(setStats).catch(() => {});
    const t = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 3200);
    return () => {
      clearInterval(t);
      document.title = prevTitle;
    };
  }, []);

  const statItems = stats
    ? [
        { value: stats.screens, label: stats.screens === 1 ? 'screen' : 'screens' },
        { value: stats.locations, label: stats.locations === 1 ? 'location' : 'locations' },
        { value: stats.cities, label: stats.cities === 1 ? 'city' : 'cities' },
      ].filter((s) => s.value > 0)
    : [];

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-wrap landing-nav-inner">
          <a href="#top" className="landing-brand">
            <span className="landing-logo" aria-hidden>{BRAND}</span>
            <span className="landing-brand-text">{BRAND_TAGLINE}</span>
          </a>
          <div className="landing-nav-actions">
            <Link to="/register" className="btn landing-btn-ghost">Register</Link>
            <Link to="/login" className="btn btn-primary">Client login</Link>
          </div>
        </div>
      </header>

      <section className="landing-hero" id="top">
        <div className="landing-wrap landing-hero-inner">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">{BRAND_TAGLINE}</span>
            <h1>Put your brand on the screens your customers see.</h1>
            <p className="landing-lead">
              Upload your ad, we approve it, and it plays on our screens. Track every play from your own advertiser portal.
            </p>
            <div className="landing-cta">
              <Link to="/register" className="btn btn-primary btn-lg">Start advertising</Link>
              <a href="#how" className="btn btn-lg landing-btn-ghost">How it works</a>
            </div>
            {statItems.length > 0 && (
              <div className="landing-stats">
                {statItems.map((s) => (
                  <div key={s.label}>
                    <strong>{s.value.toLocaleString()}</strong>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="landing-tv" aria-hidden>
            <div className="landing-tv-screen">
              {SLIDES.map((s, i) => (
                <div key={s.title} className={`landing-slide ${s.tone} ${i === slide ? 'active' : ''}`}>
                  <span>{s.kicker}</span>
                  <strong>{s.title}</strong>
                </div>
              ))}
              <div className="landing-tv-badge">● Live</div>
            </div>
            <div className="landing-tv-stand" />
          </div>
        </div>
      </section>

      <section className="landing-section" id="how">
        <div className="landing-wrap">
          <h2>How it works</h2>
          <div className="landing-steps">
            {STEPS.map((s) => (
              <div key={s.n} className="landing-step">
                <span className="landing-step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section landing-section-alt">
        <div className="landing-wrap">
          <h2>Why advertise with us</h2>
          <div className="landing-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="landing-feature">
                <span className="landing-feature-icon" aria-hidden>{f.icon}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-wrap">
          <div className="landing-band">
            <div>
              <h2>Ready to advertise?</h2>
              <p>Register in a minute. We approve your account, then you can upload ads and track every play.</p>
              <p className="landing-band-note">Already have an account? <Link to="/login">Sign in</Link></p>
            </div>
            <Link to="/register" className="btn btn-lg landing-btn-light">Register now</Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-wrap">© {new Date().getFullYear()} {BRAND} · {BRAND_TAGLINE}</div>
      </footer>
    </div>
  );
}
