import { Suspense, lazy, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, ChevronDown, MapPin, Monitor, PlayCircle, Radio } from 'lucide-react';
import { MotionConfig, motion, useScroll, useTransform } from 'framer-motion';
import { API_URL } from '../api';
import { BRAND, BRAND_TAGLINE } from '../components/common';
import { SiteNav } from '../components/landing/SiteNav';
import { SiteFooter } from '../components/landing/SiteFooter';
import { HeroScene } from '../components/landing/HeroScene';
import { CustomCursor, Magnetic, ParallaxScene, ProgressRail, getLenis, useSmoothScroll, useMediaQuery } from '../components/landing/kit';
import { HeroBackground } from '../components/landing/HeroBackground';
import { CtaMiniDash, FinalCtaTv } from '../components/landing/FinalCtaTv';
import { ProofBand, type StatItem } from '../components/landing/TrustStats';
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
import '../landing-v2.css';
import '../landing-v3.css';
import '../landing-v4.css';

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

const RAIL = [
  { id: 'top', label: 'Intro' },
  { id: 'proof', label: 'In numbers' },
  { id: 'how', label: 'How it works' },
  { id: 'why', label: 'Why ELB' },
  { id: 'dashboard', label: 'Portal' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'stories', label: 'Stories' },
  { id: 'faq', label: 'FAQ' },
];
/** The rail fades out over the closing sections so it never sits on the CTA, marquee ribbons or footer. */
const RAIL_HIDE_ON = ['#get-started', '.ft-ribbons', '.ft-marquee', '.lp-footer'];

const CTA_VENUES = ['Cafés', 'Salons', 'Gyms', 'Clinics', 'Malls'];

const HERO_WORDS = ['Put', 'your', 'brand', 'on', 'the', 'screens', 'your', 'customers'];
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const DASH_NOTES = [
  { t: 'Every play timestamped', cls: 'is-a', x: 64 },
  { t: 'Export anytime', cls: 'is-b', x: 72 },
  { t: 'Filter by screen', cls: 'is-c', x: -72 },
];

/** Scroll-linked entrance for the dashboard frame (tilted + scaled down → flat) with annotation chips. */
function DashEntrance({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 0.3'] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [12, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.92, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [80, 0]);
  const reducedMotion = usePrefersReducedMotion();
  return (
    <div ref={ref} className="dash-entrance">
      <motion.div className="dash-entrance-frame" style={reducedMotion ? undefined : { rotateX, scale, y }}>
        {children}
      </motion.div>
      {DASH_NOTES.map((n, i) => (
        <motion.span
          key={n.t}
          className={`dash-note ${n.cls}`}
          aria-hidden="true"
          initial={reducedMotion ? false : { opacity: 0, x: n.x, rotate: n.x > 0 ? 3 : -3 }}
          whileInView={{ opacity: 1, x: 0, rotate: 0 }}
          viewport={{ once: true, margin: '0px 0px -20% 0px' }}
          transition={{ type: 'spring', stiffness: 120, damping: 16, delay: 0.35 + i * 0.15 }}
        >
          <span className="lp-live-dot" />{n.t}
          <svg className="dash-note-line" viewBox="0 0 60 24" preserveAspectRatio="none">
            <motion.path
              d="M0 12 C 20 12, 30 2, 60 2"
              pathLength={1}
              className="dash-note-draw"
              initial={reducedMotion ? false : { pathOffset: 1 }}
              whileInView={{ pathOffset: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.8 + i * 0.15, ease: EASE_OUT }}
            />
          </svg>
        </motion.span>
      ))}
    </div>
  );
}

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
  const isMobile = useMediaQuery('(max-width: 767px)');
  const heroActive = useVisibilityActive(heroRef);
  const dashActive = useVisibilityActive(dashRef);
  const ctaActive = useVisibilityActive(ctaRef);
  const trustedCount = useTween(40, reduced || countReady, 1000);

  useReveal(rootRef);
  useSpotlight(rootRef);
  useSmoothScroll();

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
    fetch(`${API_URL}/public/stats`).then((r) => (r.ok ? r.json() : null)).then(setStats).catch(() => {});
    return () => {
      document.title = prevTitle;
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
    { icon: Monitor, value: stats?.screens || STAT_FALLBACKS.screens, suffix: '+', label: 'Screens live', caption: 'TV screens on air in busy local places right now.', live: true },
    { icon: Radio, value: STAT_FALLBACKS.plays, suffix: '+', label: 'Plays logged', caption: 'Every play recorded by the screen itself.' },
    { icon: MapPin, value: stats?.locations || STAT_FALLBACKS.locations, suffix: '+', label: 'Locations', caption: 'Cafés, salons, gyms, clinics and malls.' },
    { icon: BadgeCheck, value: STAT_FALLBACKS.approved, suffix: '+', label: 'Ads approved', caption: 'Checked by a real person before going live.' },
  ];


  return (
    <div className="lp" ref={rootRef}>
      <a href="#main" className="lp-skip">Skip to content</a>
      <SiteNav />
      <CustomCursor />
      <ProgressRail sections={RAIL} hideOn={RAIL_HIDE_ON} />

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
            <ParallaxScene target={heroRef} active={heroActive}>
            <div className="lp-container lp-hero-inner">
              <div className="lp-hero-copy">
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
                  <Magnetic strength={6}>
                    <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-glow lp-btn-arrow lp-hero-cta-primary">
                      <span className="lp-cta-ring-border" aria-hidden />
                      <span className="lp-btn-shimmer" aria-hidden />
                      <span className="lp-cta-label">Start advertising</span>
                      <ArrowRight size={18} aria-hidden />
                    </Link>
                  </Magnetic>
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
                <HeroScene active={heroActive && !reduced} />
              </div>
            </div>
            </ParallaxScene>
            <a
              href="#proof"
              className="lp-arc-btn"
              aria-label="Scroll down to ELB in numbers"
              onClick={(e) => {
                const l = getLenis();
                if (!l) return;
                e.preventDefault();
                l.scrollTo('#proof', { offset: -96 });
              }}
            >
              <ChevronDown size={22} aria-hidden />
            </a>
          </section>
        </MotionConfig>

        {/* ================= Proof counters + brand marquee (off-white) ================= */}
        <ProofBand stats={statItems} />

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
            <DashEntrance>
              <Suspense fallback={<div className="dash-skeleton" aria-hidden />}>
                <LiveDashboard />
              </Suspense>
            </DashEntrance>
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

        {/* ================= Final CTA (full-width curved violet-indigo section interlocking with footer) ================= */}
        <MotionConfig reducedMotion="user">
          <section
            ref={ctaRef}
            className={`lp-final elb-dark ${!ctaActive || reduced ? 'is-paused' : ''} ${ctaSeen || reduced ? 'is-cta-in' : ''}`}
            id="get-started"
            aria-labelledby="cta-title"
          >
            {/* Top ellipse curve blending white FAQ into violet CTA */}
            <svg className="fcta-wave-top" viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 0H1440V8C1180 56 880 64 720 64C560 64 260 56 0 8Z" />
            </svg>

            <div className="lp-final-bg" aria-hidden="true">
              <span className="fcta-beam fcta-beam-a" />
              <span className="fcta-beam fcta-beam-b" />
            </div>

            <div className="lp-container lp-final-inner" ref={ctaRevealRef}>
              <motion.div
                className="lp-final-copy"
                initial={reduced ? false : isMobile ? { opacity: 0, y: 28 } : { opacity: 0, x: -40 }}
                animate={ctaSeen || reduced ? { opacity: 1, x: 0, y: 0 } : undefined}
                transition={{ type: 'spring', stiffness: 120, damping: 18 }}
              >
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
                  <Magnetic strength={6}>
                    <Link to="/register" className="lp-btn lp-btn-white lp-btn-lg lp-btn-arrow lp-btn-white-ring">
                      <span className="lp-cta-ring-border lp-white-ring-border" aria-hidden />
                      <span className="lp-btn-shimmer lp-white-shimmer" aria-hidden />
                      <span className="lp-cta-label">Start advertising</span>
                      <ArrowRight size={18} aria-hidden />
                    </Link>
                  </Magnetic>
                  <p className="lp-final-sign">Already advertising? <Link to="/login">Sign in</Link></p>
                </div>
              </motion.div>

              <motion.div
                className="fcta-visual"
                initial={reduced ? false : isMobile ? { opacity: 0, y: 28 } : { opacity: 0, x: 40 }}
                animate={ctaSeen || reduced ? { opacity: 1, x: 0, y: 0 } : undefined}
                transition={{ type: 'spring', stiffness: 120, damping: 18, delay: reduced ? 0 : 0.08 }}
              >
                <FinalCtaTv />
                <CtaMiniDash />
              </motion.div>
            </div>

            {/* Curved signal wave + venue pill marquee along bottom curve */}
            <svg className="fcta-signal-wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M0 24 Q 720 96 1440 24"
                fill="none"
                stroke="rgba(255, 255, 255, 0.22)"
                strokeWidth="1.5"
                strokeDasharray="6 8"
              />
              <path
                className="fcta-signal-highlight"
                d="M0 24 Q 720 96 1440 24"
                fill="none"
                stroke="url(#fcta-wave-glow)"
                strokeWidth="2.5"
                strokeLinecap="round"
                pathLength={1}
              />
              <defs>
                <linearGradient id="fcta-wave-glow" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#A78BFA" stopOpacity="0" />
                  <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>

            <div className="fcta-venues" aria-hidden="true">
              <div className="fcta-venues-track">
                {[...CTA_VENUES, ...CTA_VENUES, ...CTA_VENUES, ...CTA_VENUES].map((v, i) => (
                  <span key={`${v}-${i}`} className="fcta-venue-pill">{v}</span>
                ))}
              </div>
            </div>
          </section>
        </MotionConfig>
      </main>

      <SiteFooter />
    </div>
  );
}
