import { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarRange, Monitor, Palette, type LucideIcon } from 'lucide-react';
import { SectionHead } from './SectionHead';
import { usePrefersReducedMotion, useTween } from './motion';
import { EASE_OUT, LandIn, useLanded } from './kit';
import { TYPICAL_CAMPAIGN } from './site';

const FACTORS: { key: string; icon: LucideIcon; title: string; text: string; detail: string }[] = [
  { key: 'screens', icon: Monitor, title: 'Screens', text: 'How many, and in which locations', detail: 'Busier locations reach more people. Pick one screen near your shop or a whole cluster across the city.' },
  { key: 'duration', icon: CalendarRange, title: 'Duration', text: 'The dates and hours you run', detail: 'Run for a weekend sale or a whole season, all day or only during your peak hours.' },
  { key: 'creative', icon: Palette, title: 'Creative', text: 'Photo or video, your own or ours', detail: 'Bring your own photo or video, or ask our team to adapt your artwork to the big screen.' },
];

const INCLUDES = ['Review and approval of every ad', 'Your own advertiser portal', 'Proof-of-play reports and CSV export', 'Support from a real person'];

/** Rough reach estimate: one 15-second slot in a 5-minute loop, 12 hours a day. */
const PLAYS_PER_SCREEN_DAY = 144;

function DrawCheck({ i }: { i: number }) {
  const landed = useLanded();
  const reduced = usePrefersReducedMotion();
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <motion.path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray="1"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={landed ? { strokeDashoffset: 0 } : { strokeDashoffset: 1 }}
        transition={{ duration: 0.45, delay: i * 0.22, ease: EASE_OUT }}
      />
    </svg>
  );
}

/** A value that pops each time it changes (slider readouts). */
function Pop({ v }: { v: number }) {
  const reduced = usePrefersReducedMotion();
  return (
    <motion.b key={v} initial={reduced ? false : { y: -6, opacity: 0.4, scale: 1.15 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
      {v}
    </motion.b>
  );
}

export function Pricing() {
  const reduced = usePrefersReducedMotion();
  const [factor, setFactor] = useState('screens');
  const [screens, setScreens] = useState(4);
  const [days, setDays] = useState(14);
  const est = useTween(screens * days * PLAYS_PER_SCREEN_DAY, true, 400);
  const sId = useId();
  const dId = useId();
  const active = FACTORS.find((f) => f.key === factor)!;

  return (
    <section className="lp-section lp-pricing" id="pricing" aria-labelledby="pricing-title">
      <div className="lp-container">
        <SectionHead
          id="pricing-title"
          eyebrow="Pricing"
          title={<>Pay only for the screens you <em>choose</em></>}
          intro="Tell us what you need and we send a clear quote. No hidden fees and no long contracts."
        />

        <div className="quote-wrap">
        <span className="quote-aura" aria-hidden />
        <div className="quote">
          <LandIn from="left" className="quote-slot quote-slot-main">
          <div className="quote-main">
            <p className="lp-label">What drives your price</p>
            <div className="quote-tiles" role="group" aria-label="Price factors">
              {FACTORS.map((f, i) => (
                <motion.button
                  key={f.key}
                  type="button"
                  className="quote-tile"
                  aria-pressed={factor === f.key}
                  onClick={() => setFactor(f.key)}
                  initial={reduced ? false : { opacity: 0, y: 24, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ type: 'spring', stiffness: 140, damping: 16, delay: 0.45 + i * 0.11 }}
                >
                  <span className="quote-tile-ico" aria-hidden><f.icon size={18} strokeWidth={1.8} /></span>
                  <b>{f.title}</b>
                  <small>{f.text}</small>
                </motion.button>
              ))}
            </div>
            <p className="quote-detail" aria-live="polite">{active.detail}</p>

            <div className="quote-est">
              <div className="quote-est-head">
                <p className="lp-label">Reach estimator</p>
                <span className="quote-est-badge lp-mono">Estimate only</span>
              </div>
              <div className="quote-slider">
                <label htmlFor={sId}>Screens <Pop v={screens} /></label>
                <input id={sId} type="range" min={1} max={20} value={screens} onChange={(e) => setScreens(+e.target.value)} style={{ ['--v' as string]: `${((screens - 1) / 19) * 100}%` }} />
              </div>
              <div className="quote-slider">
                <label htmlFor={dId}>Days <Pop v={days} /></label>
                <input id={dId} type="range" min={1} max={90} value={days} onChange={(e) => setDays(+e.target.value)} style={{ ['--v' as string]: `${((days - 1) / 89) * 100}%` }} />
              </div>
              <div className="quote-est-out" aria-live="polite">
                <strong className="lp-num">≈ {Math.round(est).toLocaleString('en-IN')}</strong>
                <span>estimated plays · based on a 15s slot in a 5-minute loop, 12 hours a day</span>
              </div>
            </div>
          </div>
          </LandIn>

          <LandIn from="right" delay={0.12} className="quote-slot quote-slot-side">
          <div className="quote-side elb-dark">
            <span className="quote-side-glow" aria-hidden />
            <p className="lp-label">Every plan includes</p>
            <ul className="quote-checks">
              {INCLUDES.map((t, i) => <li key={t}><span aria-hidden><DrawCheck i={i} /></span>{t}</li>)}
            </ul>
            <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-block lp-btn-arrow quote-cta">
              <span>Get a quote</span> <ArrowRight size={18} aria-hidden />
            </Link>
            <p className="lp-mono quote-fine">No hidden fees · No long contracts</p>
          </div>
          </LandIn>
        </div>
        <p className="quote-typical">
          <span className="lp-live-dot" aria-hidden />
          Typical campaign: <b>~₹{TYPICAL_CAMPAIGN.amount.toLocaleString('en-IN')} / {TYPICAL_CAMPAIGN.per}</b>
          <small>estimate</small>
        </p>
        </div>
      </div>
    </section>
  );
}
