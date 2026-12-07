import { Quote, TrendingUp } from 'lucide-react';
import { TESTIMONIALS } from './data';
import { SectionHead } from './SectionHead';
import { LandIn, type LandFrom } from './kit';

const FROM: LandFrom[] = ['left', 'bottom', 'right'];
const DRIFT = [10, 20, 14];

/**
 * Three quotes that land from the left, bottom and right, then settle into the
 * staggered masonry offsets. PLACEHOLDER content: replace with real, approved quotes and rating.
 */
export function Testimonials() {
  return (
    <section className="lp-section lp-testimonials" id="stories" aria-labelledby="stories-title">
      <div className="lp-container">
        <SectionHead
          id="stories-title"
          eyebrow="Advertiser stories"
          title={<>Small brands, <em>big</em> screens</>}
          intro="Local businesses use ELB to reach people right where they shop, eat and wait."
        />

        <ul className="tm-grid">
          {TESTIMONIALS.map((t, i) => (
            <LandIn key={t.name} as="li" from={FROM[i]} index={i} drift={DRIFT[i]} className={`tm-slot tm-slot-${i}`}>
              <div className={`tm-card lp-spot kit-spot tm-${i}`}>
                <figure>
                  <Quote size={22} className="tm-mark" aria-hidden />
                  <blockquote>{t.quote}</blockquote>
                  <figcaption>
                    <span className="tm-avatar" aria-hidden>{t.initials}</span>
                    <span className="tm-who"><b>{t.name}</b><small>{t.business}</small></span>
                  </figcaption>
                </figure>
                <span className="tm-metric lp-mono"><TrendingUp size={13} aria-hidden /> {t.metric}</span>
              </div>
            </LandIn>
          ))}
        </ul>
        <p className="tm-note lp-mono">Sample stories for illustration</p>
      </div>
    </section>
  );
}
