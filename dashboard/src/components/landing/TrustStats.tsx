import { BadgeCheck, MapPin, Monitor, Radio, type LucideIcon } from 'lucide-react';
import { TRUST_BRANDS } from './data';
import { CountUp, Sparkline } from './motion';

export interface StatItem { icon: LucideIcon; value: number; suffix: string; label: string; trend: number[]; live?: boolean }

export const statIcons = { Monitor, Radio, MapPin, BadgeCheck };

/** Off-white logo marquee band + separate off-white section with vivid violet stats card. */
export function TrustStats({ stats }: { stats: StatItem[] }) {
  const row = [...TRUST_BRANDS, ...TRUST_BRANDS];
  return (
    <>
      <section className="lp-trust-band" aria-labelledby="trust-title">
        <div className="lp-container">
          <p id="trust-title" className="lp-trust-label">Trusted by local brands</p>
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
      </section>

      <section className="lp-stats-sec" aria-label="ELB in numbers">
        <div className="lp-container">
          <div className="lp-stats-card elb-dark lp-reveal">
            <ul className="lp-stats lp-stagger lp-reveal">
              {stats.map((s) => (
                <li key={s.label} className="lp-stat">
                  <span className="lp-stat-top">
                    <span className="lp-stat-icon" aria-hidden><s.icon size={16} strokeWidth={1.8} /></span>
                    {s.live ? <span className="lp-stat-live"><span className="lp-live-dot" aria-hidden /> Live</span> : <Sparkline data={s.trend} width={64} height={22} />}
                  </span>
                  <strong><CountUp value={s.value} suffix={s.suffix} /></strong>
                  <span className="lp-stat-label">{s.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
