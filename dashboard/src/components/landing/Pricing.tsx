import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarRange, Check, Monitor, Palette, type LucideIcon } from 'lucide-react';
import { SectionHead } from './SectionHead';
import { useTween } from './motion';

const FACTORS: { key: string; icon: LucideIcon; title: string; text: string; detail: string }[] = [
  { key: 'screens', icon: Monitor, title: 'Screens', text: 'How many, and in which locations', detail: 'Busier locations reach more people. Pick one screen near your shop or a whole cluster across the city.' },
  { key: 'duration', icon: CalendarRange, title: 'Duration', text: 'The dates and hours you run', detail: 'Run for a weekend sale or a whole season, all day or only during your peak hours.' },
  { key: 'creative', icon: Palette, title: 'Creative', text: 'Photo or video, your own or ours', detail: 'Bring your own photo or video, or ask our team to adapt your artwork to the big screen.' },
];

const INCLUDES = ['Review and approval of every ad', 'Your own advertiser portal', 'Proof-of-play reports and CSV export', 'Support from a real person'];

/** Rough reach estimate: one 15-second slot in a 5-minute loop, 12 hours a day. */
const PLAYS_PER_SCREEN_DAY = 144;

export function Pricing() {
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

        <div className="quote lp-reveal">
          <div className="quote-main">
            <p className="lp-label">What drives your price</p>
            <div className="quote-tiles" role="group" aria-label="Price factors">
              {FACTORS.map((f) => (
                <button key={f.key} type="button" className="quote-tile" aria-pressed={factor === f.key} onClick={() => setFactor(f.key)}>
                  <span className="quote-tile-ico" aria-hidden><f.icon size={18} strokeWidth={1.8} /></span>
                  <b>{f.title}</b>
                  <small>{f.text}</small>
                </button>
              ))}
            </div>
            <p className="quote-detail" aria-live="polite">{active.detail}</p>

            <div className="quote-est">
              <div className="quote-est-head">
                <p className="lp-label">Reach estimator</p>
                <span className="quote-est-badge lp-mono">Estimate only</span>
              </div>
              <div className="quote-slider">
                <label htmlFor={sId}>Screens <b>{screens}</b></label>
                <input id={sId} type="range" min={1} max={20} value={screens} onChange={(e) => setScreens(+e.target.value)} style={{ ['--v' as string]: `${((screens - 1) / 19) * 100}%` }} />
              </div>
              <div className="quote-slider">
                <label htmlFor={dId}>Days <b>{days}</b></label>
                <input id={dId} type="range" min={1} max={90} value={days} onChange={(e) => setDays(+e.target.value)} style={{ ['--v' as string]: `${((days - 1) / 89) * 100}%` }} />
              </div>
              <div className="quote-est-out" aria-live="polite">
                <strong className="lp-num">≈ {Math.round(est).toLocaleString('en-IN')}</strong>
                <span>estimated plays · based on a 15s slot in a 5-minute loop, 12 hours a day</span>
              </div>
            </div>
          </div>

          <div className="quote-side elb-dark">
            <span className="quote-side-glow" aria-hidden />
            <p className="lp-label">Every plan includes</p>
            <ul className="quote-checks">
              {INCLUDES.map((t) => <li key={t}><span aria-hidden><Check size={14} strokeWidth={2.6} /></span>{t}</li>)}
            </ul>
            <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-block lp-btn-glow lp-btn-arrow">
              Get a quote <ArrowRight size={18} aria-hidden />
            </Link>
            <p className="lp-mono quote-fine">No hidden fees · No long contracts</p>
          </div>
        </div>
      </div>
    </section>
  );
}
