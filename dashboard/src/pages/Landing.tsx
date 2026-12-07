import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, MapPin, Monitor, PlayCircle, Radio } from 'lucide-react';
import { API_URL } from '../api';
import { BRAND, BRAND_TAGLINE } from '../components/common';
import { SiteNav } from '../components/landing/SiteNav';
import { SiteFooter } from '../components/landing/SiteFooter';
import { HeroTv } from '../components/landing/HeroTv';
import { TrustStats, type StatItem } from '../components/landing/TrustStats';
import { HowItWorks } from '../components/landing/HowItWorks';
import { Bento } from '../components/landing/Bento';
import { Pricing } from '../components/landing/Pricing';
import { Testimonials } from '../components/landing/Testimonials';
import { SectionHead } from '../components/landing/SectionHead';
import { Faq, type FaqItem } from '../components/landing/Faq';
import { useReveal, useSpotlight } from '../components/landing/motion';
import { AVATAR_STACK } from '../components/landing/data';
import { STAT_FALLBACKS } from '../components/landing/site';
import { MAX_UPLOAD_BYTES } from '../media';
import '../design-tokens.css';
import '../landing.css';

/** Heavy, below-the-fold chart code is split into its own chunk. */
const LiveDashboard = lazy(() => import('../components/landing/LiveDashboard'));

interface Stats { screens: number; locations: number; cities: number }

const maxMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
const FAQS: FaqItem[] = [
  { q: 'How long does approval take?', a: 'Our team reviews new ads during working hours, and most are checked within one working day. You can follow the status of every ad in your portal, from upload to live.' },
  { q: 'Which ad formats can I upload?', a: `Videos in MP4 and images in JPG, PNG or WebP, up to ${maxMb} MB per file. Landscape 16:9 at 1920×1080 looks best on our screens.` },
  { q: 'How is each play tracked?', a: 'The screen itself records a log entry every time your ad plays. Those logs feed your portal, so you see real plays by day, screen and ad, and can download them as a proof-of-play report.' },
  { q: 'Can I change my dates or screens later?', a: 'Yes. You can update the screens, dates and hours for an ad from your portal. Changes to a live ad are reviewed by our team before they take effect.' },
  { q: 'How much does it cost?', a: 'Pricing depends on how many screens you choose, how long your campaign runs and the hours you want. Register or contact us and we send you a clear quote with no hidden fees.' },
  { q: 'What support do I get?', a: 'Every advertiser can reach our team by email or phone. We help with creative sizing, scheduling and reports, so you never have to work it out alone.' },
];

/** Public home page; "Client login" leads to the sign-in page. */
export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  useReveal(rootRef);
  useSpotlight(rootRef);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${BRAND} · ${BRAND_TAGLINE}: ads on real screens, proof of every play`;
    document.documentElement.classList.add('lp-smooth');
    fetch(`${API_URL}/public/stats`).then((r) => (r.ok ? r.json() : null)).then(setStats).catch(() => {});
    return () => {
      document.title = prevTitle;
      document.documentElement.classList.remove('lp-smooth');
    };
  }, []);

  // Real network numbers where the API has them; placeholders otherwise (see site.ts).
  const statItems: StatItem[] = [
    { icon: Monitor, value: stats?.screens || STAT_FALLBACKS.screens, suffix: '+', label: 'Screens live', trend: [], live: true },
    { icon: Radio, value: STAT_FALLBACKS.plays, suffix: '+', label: 'Plays logged', trend: [3, 4, 4, 6, 5, 7, 8, 9] },
    { icon: MapPin, value: stats?.locations || STAT_FALLBACKS.locations, suffix: '+', label: 'Locations', trend: [2, 3, 3, 4, 5, 5, 6, 7] },
    { icon: BadgeCheck, value: STAT_FALLBACKS.approved, suffix: '+', label: 'Ads approved', trend: [4, 3, 5, 6, 6, 7, 9, 10] },
  ];

  return (
    <div className="lp" ref={rootRef}>
      <a href="#main" className="lp-skip">Skip to content</a>
      <SiteNav />

      <main id="main" tabIndex={-1}>
        {/* ================= Hero (dark mesh) ================= */}
        <section className="lp-hero elb-dark" id="top" tabIndex={-1} aria-labelledby="hero-title">
          <div className="lp-hero-bg" aria-hidden><span className="lp-hero-grid" /></div>
          <div className="lp-container lp-hero-inner">
            <div className="lp-hero-copy">
              <p className="lp-chip-label"><span className="lp-live-dot" aria-hidden /> On air <span aria-hidden>·</span> {BRAND_TAGLINE}</p>
              <h1 id="hero-title" className="lp-display">
                Put your brand on the screens your customers <em>see.</em>
              </h1>
              <p className="lp-lead lp-hero-lead">
                Upload a photo or video, we approve it, and it plays on TV screens in busy places. Track every single play from your own portal.
              </p>
              <div className="lp-cta-row">
                <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-glow lp-btn-arrow">
                  Start advertising <ArrowRight size={18} aria-hidden />
                </Link>
                <a href="#how" className="lp-btn lp-btn-ghost lp-btn-lg">
                  <PlayCircle size={18} aria-hidden /> How it works
                </a>
              </div>
              <div className="lp-hero-proof">
                <p className="lp-mono">No agencies · No paperwork · Every play logged</p>
                <div className="lp-avatars">
                  <span className="lp-avatar-stack" aria-hidden>
                    {AVATAR_STACK.map((a, i) => <span key={a} className={`lp-av lp-av-${i}`}>{a}</span>)}
                  </span>
                  <span>Trusted by <b>40+</b> local brands</span>
                </div>
              </div>
            </div>
            <div className="lp-hero-visual">
              <HeroTv />
            </div>
          </div>
        </section>

        {/* ================= Trust marquee + stats (deep ink) ================= */}
        <TrustStats stats={statItems} />

        {/* ================= How it works (paper) ================= */}
        <HowItWorks />

        {/* ================= Why ELB bento (lavender tint) ================= */}
        <Bento />

        {/* ================= Live dashboard (dark) ================= */}
        <section className="lp-section lp-dash elb-dark" id="dashboard" aria-labelledby="dash-title">
          <div className="lp-dash-glow" aria-hidden />
          <div className="lp-container">
            <SectionHead
              id="dash-title"
              eyebrow="Advertiser portal"
              title={<>See every play, <em>as it happens.</em></>}
              intro="Your ads, schedules and results live in one place. No calls or emails needed to see how your campaign is doing."
            />
            <Suspense fallback={<div className="dash-skeleton" aria-hidden />}>
              <LiveDashboard />
            </Suspense>
          </div>
        </section>

        {/* ================= Pricing (paper) ================= */}
        <Pricing />

        {/* ================= Testimonials (gradient) ================= */}
        <Testimonials />

        {/* ================= FAQ (white, two columns) ================= */}
        <section className="lp-section lp-faq-sec" id="faq" aria-labelledby="faq-title">
          <div className="lp-container lp-faq-wrap">
            <SectionHead
              id="faq-title"
              eyebrow="FAQ"
              align="left"
              title={<>Questions, <em>answered</em></>}
              intro="Everything advertisers ask us before their first campaign."
            >
              <div className="lp-help-card">
                <b>Still have questions?</b>
                <p>Our team answers within one working day, by email or phone.</p>
                <a className="lp-btn lp-btn-ghost lp-btn-sm lp-btn-arrow" href="#contact">Contact us <ArrowRight size={16} aria-hidden /></a>
              </div>
            </SectionHead>
            <div className="lp-reveal"><Faq items={FAQS} /></div>
          </div>
        </section>

        {/* ================= Final CTA (bright violet floating banner on off-white) ================= */}
        <section className="lp-final" id="get-started" aria-labelledby="cta-title">
          <div className="lp-final-card elb-dark">
            <div className="lp-final-bg" aria-hidden />
            <div className="lp-final-inner">
              <div className="lp-final-copy lp-reveal">
                <p className="lp-eyebrow">Get started</p>
                <h2 id="cta-title" className="lp-display-cta">Ready to go <em>on air</em>?</h2>
                <p className="lp-lead">Register in a minute. We approve your account, then you can upload ads and track every play.</p>
                <div className="lp-final-actions">
                  <Link to="/register" className="lp-btn lp-btn-white lp-btn-lg lp-btn-arrow">
                    Start advertising <ArrowRight size={18} aria-hidden />
                  </Link>
                  <p className="lp-final-sign">Already advertising? <Link to="/login">Sign in</Link></p>
                </div>
              </div>
              <div className="lp-final-tv" aria-hidden>
                <div className="lp-final-screen"><span className="lp-live-dot" /><b>ON AIR</b><i /></div>
                <span className="lp-final-stand" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
