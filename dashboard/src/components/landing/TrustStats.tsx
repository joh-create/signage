import { BadgeCheck, MapPin, Monitor, Radio, type LucideIcon } from 'lucide-react';
import { TRUST_BRANDS } from './data';
import { CountUp } from './motion';
import { LandIn } from './kit';

export interface StatItem {
  icon: LucideIcon;
  value: number;
  suffix: string;
  label: string;
  caption: string;
  live?: boolean;
}

export const statIcons = { Monitor, Radio, MapPin, BadgeCheck };

/**
 * Proof band directly under the hero: four tight, equal-height number cards dropping in
 * from the top with a stagger and count-up, followed by the local brands marquee.
 */
export function ProofBand({ stats }: { stats: StatItem[] }) {
  const row = [...TRUST_BRANDS, ...TRUST_BRANDS];
  return (
    <section className="lp-section lp-proof" id="proof" aria-labelledby="proof-title">
      <div className="lp-container">
        <h2 id="proof-title" className="sr-only">ELB in numbers</h2>
        <ul className="pb-grid">
          {stats.map((s, i) => {
            const Icon = s.icon;
            return (
              <LandIn key={s.label} as="li" from="top" index={i} className="pb-slot">
                <div className="pb-card kit-spot">
                  <span className="pb-top">
                    <span className="pb-icon" aria-hidden><Icon size={18} /></span>
                    {s.live && <span className="pb-live lp-mono"><span className="lp-live-dot" aria-hidden />Live</span>}
                  </span>
                  <strong className="pb-num"><CountUp value={s.value} suffix={s.suffix} duration={1800} /></strong>
                  <span className="pb-label lp-mono">{s.label}</span>
                  <p className="pb-caption">{s.caption}</p>
                </div>
              </LandIn>
            );
          })}
        </ul>
        <div className="pb-brands">
          <p className="lp-trust-label">Trusted by local brands</p>
          <div className="lp-marquee" role="region" tabIndex={0} aria-label="Local brands advertising with ELB (sample names)">
            <ul className="lp-marquee-track">
              {row.map((b, i) => (
                <li key={`${b}-${i}`} aria-hidden={i >= TRUST_BRANDS.length} className={`lp-brand lp-brand-${i % 4}`}>
                  <span className="lp-brand-mark" aria-hidden />{b}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
