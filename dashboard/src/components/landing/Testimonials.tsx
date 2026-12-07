import { Quote, TrendingUp } from 'lucide-react';
import { TESTIMONIALS } from './data';
import { SectionHead } from './SectionHead';

/** Staggered masonry of three quotes. PLACEHOLDER content: replace with real, approved quotes. */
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
        <ul className="tm-grid lp-stagger lp-reveal">
          {TESTIMONIALS.map((t, i) => (
            <li key={t.name} className={`tm-card lp-spot tm-${i}`}>
              <figure>
                <Quote size={22} className="tm-mark" aria-hidden />
                <blockquote>{t.quote}</blockquote>
                <figcaption>
                  <span className="tm-avatar" aria-hidden>{t.initials}</span>
                  <span className="tm-who"><b>{t.name}</b><small>{t.business}</small></span>
                </figcaption>
              </figure>
              <span className="tm-metric lp-mono"><TrendingUp size={13} aria-hidden /> {t.metric}</span>
            </li>
          ))}
        </ul>
        <p className="tm-note lp-mono">Sample stories for illustration</p>
      </div>
    </section>
  );
}
