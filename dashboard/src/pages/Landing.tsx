import { Suspense, lazy, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, MapPin, Monitor, PlayCircle, Radio } from 'lucide-react';
import { MotionConfig, motion } from 'framer-motion';
import { API_URL } from '../api';
import { BRAND, BRAND_TAGLINE } from '../components/common';
import { SiteNav } from '../components/landing/SiteNav';
import { SiteFooter } from '../components/landing/SiteFooter';
import { HeroTv } from '../components/landing/HeroTv';
import { HeroBackground } from '../components/landing/HeroBackground';
import { FinalCtaTv } from '../components/landing/FinalCtaTv';
import { TrustStats, type StatItem } from '../components/landing/TrustStats';
import { HowItWorks } from '../components/landing/HowItWorks';
import { Bento } from '../components/landing/Bento';
import { Pricing } from '../components/landing/Pricing';
import { Testimonials } from '../components/landing/Testimonials';
import { SectionHead } from '../components/landing/SectionHead';
import { Faq, type FaqItem } from '../components/landing/Faq';
import {
  useInView,
  usePrefersReducedMotion,
  useReveal,
  useSpotlight,
  useTween,
  useVisibilityActive,
} from '../components/landing/motion';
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

const HERO_WORDS = ['Put', 'your', 'brand', 'on', 'the', 'screens', 'your', 'customers'];
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Public home page; "Client login" leads to the sign-in page. */
export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const dashRef = useRef<HTMLElement>(null);
  const ctaRef = useRef<HTMLElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [countReady, setCountReady] = useState(false);
  const [howRipple, setHowRipple] = useState<{ id: number; x: number; y: number } | null>(null);

  const [ctaRevealRef, ctaSeen] = useInView<HTMLDivElement>(0.2);

  const reduced = usePrefersReducedMotion();
  const heroActive = useVisibilityActive(heroRef);
  const dashActive = useVisibilityActive(dashRef);
  const ctaActive = useVisibilityActive(ctaRef);
  const trustedCount = useTween(40, reduced || countReady, 1000);

  useReveal(rootRef);
  useSpotlight(rootRef);

  useEffect(() => {
    if (reduced) {
      setCountReady(true);
      return;
    }
    const t = window.setTimeout(() => setCountReady(true), 880);
    return () => window.clearTimeout(t);
  }, [reduced]);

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

  const triggerHowRipple = (e: MouseEvent<HTMLAnchorElement>) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    setHowRipple({ id: Date.now(), x: e.clientX - r.left, y: e.clientY - r.top });
    window.setTimeout(() => setHowRipple(null), 520);
  };

  // Real network numbers where the API has them; placeholders otherwise (see site.ts).
  const statItems: StatItem[] = [
    { icon: Monitor, value: stats?.screens || STAT_FALLBACKS.screens, suffix: '+', label: 'Screens live', trend: [], live: true },
    { icon: Radio, value: STAT_FALLBACKS.plays, suffix: '+', label: 'Plays logged', trend: [3, 4, 4, 6, 5, 7, 8, 9] },
    { icon: MapPin, value: stats?.locations || STAT_FALLBACKS.locations, suffix: '+', label: 'Locations', trend: [2, 3, 3, 4, 5, 5, 6, 7] },
    { icon: BadgeCheck, value: STAT_FALLBACKS.approved, suffix: '+', label: 'Ads approved', trend: [4, 3, 5, 6, 6, 7, 9, 10] },
  ];

  const chipWords = ['On', 'air', '·', ...BRAND_TAGLINE.split(' ')];

  return (
    <div className="lp" ref={rootRef}>
      <a href="#main" className="lp-skip">Skip to content</a>
      <SiteNav />

      <main id="main" tabIndex={-1}>
        {/* ================= Hero (dark mesh) ================= */}
        <MotionConfig reducedMotion="user">
          <section
            ref={heroRef}
            className={`lp-hero elb-dark ${!heroActive || reduced ? 'is-paused' : ''}`}
            id="top"
            tabIndex={-1}
            aria-labelledby="hero-title"
          >
            <HeroBackground heroRef={heroRef} active={heroActive} />
            <div className="lp-container lp-hero-inner">
              <div className="lp-hero-copy">
                <motion.p
                  className="lp-chip-label"
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                >
                  <span className="lp-live-dot" aria-hidden />
                  <span className="sr-only">On air · {BRAND_TAGLINE}</span>
                  <span className="lp-chip-words" aria-hidden="true">
                    {chipWords.map((w, i) => (
                      <motion.span
                        key={`${w}-${i}`}
                        className="lp-chip-word"
                        initial={reduced ? false : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.18, delay: reduced ? 0 : 0.08 + i * 0.045, ease: EASE_OUT }}
                      >
                        {w}
                      </motion.span>
                    ))}
                  </span>
                </motion.p>

                <h1 id="hero-title" className="lp-display">
                  {HERO_WORDS.map((word, i) => (
                    <span key={`${word}-${i}`} className="lp-word-mask">
                      <motion.span
                        className="lp-word-inner"
                        initial={reduced ? false : { y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.26, delay: reduced ? 0 : 0.06 + i * 0.07, ease: EASE_OUT }}
                      >
                        {word}
                      </motion.span>
                    </span>
                  )).reduce<ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, ' ', el]), [])}{' '}
                  <span className="lp-word-mask lp-word-em-wrap">
                    <motion.em
                      className="lp-word-inner lp-hero-em-sweep"
                      initial={reduced ? false : { y: '105%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      transition={{ duration: 0.26, delay: reduced ? 0 : 0.06 + HERO_WORDS.length * 0.07, ease: EASE_OUT }}
                    >
                      see.
                    </motion.em>
                    <svg className="lp-hero-underline" viewBox="0 0 120 14" fill="none" aria-hidden="true">
                      <motion.path
                        d="M3 10.5C32 3.5 84 2.5 117 8.5"
                        pathLength={1}
                        strokeDasharray="1"
                        stroke="url(#lp-hero-ul-grad)"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        initial={reduced ? false : { strokeDashoffset: 1, opacity: 0 }}
                        animate={{ strokeDashoffset: 0, opacity: 1 }}
                        transition={{ duration: 0.28, delay: reduced ? 0 : 0.78, ease: EASE_OUT }}
                      />
                      <defs>
                        <linearGradient id="lp-hero-ul-grad" x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="#9B7AF1" />
                          <stop offset="55%" stopColor="#D8C4FF" />
                          <stop offset="100%" stopColor="#6EE7B7" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </span>
                </h1>

                <motion.p
                  className="lp-lead lp-hero-lead"
                  initial={reduced ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: reduced ? 0 : 0.44, ease: EASE_OUT }}
                >
                  Upload a photo or video, we approve it, and it plays on TV screens in busy places. Track every single play from your own portal.
                </motion.p>

                <motion.div
                  className="lp-cta-row"
                  initial={reduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24, delay: 0.56 }}
                >
                  <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-glow lp-btn-arrow lp-hero-cta-primary">
                    <span className="lp-cta-ring-border" aria-hidden />
                    <span className="lp-btn-shimmer" aria-hidden />
                    <span className="lp-cta-label">Start advertising</span>
                    <ArrowRight size={18} aria-hidden />
                  </Link>
                  <a
                    href="#how"
                    className="lp-btn lp-btn-ghost lp-btn-lg lp-hero-cta-how"
                    onClick={triggerHowRipple}
                  >
                    {howRipple && (
                      <span
                        key={howRipple.id}
                        className="lp-btn-ripple"
                        style={{ left: howRipple.x, top: howRipple.y }}
                        aria-hidden
                      />
                    )}
                    <PlayCircle className="lp-how-play-ico" size={18} aria-hidden />
                    <span>How it works</span>
                  </a>
                </motion.div>

                <div className="lp-hero-proof">
                  <p className="lp-mono lp-mono-marquee">No agencies · No paperwork · Every play logged</p>
                  <div className="lp-avatars">
                    <span className="lp-avatar-stack" aria-hidden>
                      {AVATAR_STACK.map((a, i) => (
                        <motion.span
                          key={a}
                          className={`lp-av lp-av-${i}`}
                          initial={reduced ? false : { scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 420, damping: 20, delay: 0.68 + i * 0.055 }
                          }
                        >
                          {a}
                        </motion.span>
                      ))}
                    </span>
                    <span>
                      Trusted by <b>{Math.round(trustedCount)}+</b> local brands
                    </span>
                  </div>
                </div>
              </div>
              <div className="lp-hero-visual">
                <HeroTv />
              </div>
            </div>
          </section>
        </MotionConfig>

        {/* ================= Trust marquee + stats (deep ink) ================= */}
        <TrustStats stats={statItems} />

        {/* ================= How it works (paper) ================= */}
        <HowItWorks />

        {/* ================= Why ELB bento (lavender tint) ================= */}
        <Bento />

        {/* ================= Live dashboard (dark) ================= */}
        <section
          ref={dashRef}
          className={`lp-section lp-dash elb-dark ${!dashActive || reduced ? 'is-paused' : ''}`}
          id="dashboard"
          aria-labelledby="dash-title"
        >
          <div className="lp-dash-bg" aria-hidden="true">
            <span className="lp-dash-grid" />
            <span className="lp-dash-orb lp-dash-orb-violet" />
            <span className="lp-dash-orb lp-dash-orb-emerald" />
            <div className="lp-dash-particles">
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={`lp-dash-p ${i >= 4 ? 'lp-dash-p-desk' : ''}`} style={{ ['--k' as string]: i }} />
              ))}
            </div>
          </div>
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
        <MotionConfig reducedMotion="user">
          <section
            ref={ctaRef}
            className={`lp-final ${!ctaActive || reduced ? 'is-paused' : ''} ${ctaSeen && !reduced ? 'is-cta-in' : ''}`}
            id="get-started"
            aria-labelledby="cta-title"
          >
            <div className="lp-final-card elb-dark" ref={ctaRevealRef}>
              <div className="lp-final-bg" aria-hidden />
              <div className="lp-final-inner">
                <div className="lp-final-copy">
                  <p className="lp-eyebrow">Get started</p>
                  <h2 id="cta-title" className="lp-display-cta">
                    {['Ready', 'to', 'go'].map((w, i) => (
                      <span key={w} className="lp-word-mask-cta">
                        <span className="lp-cta-word" style={{ animationDelay: `${i * 55}ms` }}>
                          {w}
                        </span>
                      </span>
                    )).reduce<ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, ' ', el]), [])}{' '}
                    <span className="lp-word-mask-cta">
                      <em className="lp-cta-word lp-final-em-shimmer" style={{ animationDelay: '165ms' }}>
                        on air
                      </em>
                    </span>
                    <span className="lp-word-mask-cta">
                      <span className="lp-cta-word" style={{ animationDelay: '220ms' }}>
                        ?
                      </span>
                    </span>
                  </h2>
                  <p className="lp-lead">Register in a minute. We approve your account, then you can upload ads and track every play.</p>
                  <div className="lp-final-actions">
                    <Link to="/register" className="lp-btn lp-btn-white lp-btn-lg lp-btn-arrow lp-btn-white-ring">
                      <span className="lp-cta-ring-border lp-white-ring-border" aria-hidden />
                      <span className="lp-btn-shimmer lp-white-shimmer" aria-hidden />
                      <span className="lp-cta-label">Start advertising</span>
                      <ArrowRight size={18} aria-hidden />
                    </Link>
                    <p className="lp-final-sign">Already advertising? <Link to="/login">Sign in</Link></p>
                  </div>
                </div>
                <FinalCtaTv />
              </div>
            </div>
          </section>
        </MotionConfig>
      </main>

      <SiteFooter />
    </div>
  );
}
