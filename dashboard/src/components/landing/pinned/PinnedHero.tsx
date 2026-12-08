import { Fragment, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ADS, COPY, GHOST_LINES, HERO_COLORS, HERO_FONT, LINE_SHIFT, PIN_VH } from './heroConfig';
import { useFitHeadline } from './useFitHeadline';
import { useHeroScroll } from './useHeroScroll';
import { usePrefersReducedMotion } from '../motion';
import './pinned-hero.css';

/**
 * Cinematic, scroll-driven hero (GSAP + ScrollTrigger).
 *
 *   .ph-wrap    short scroll runway (PIN_VH), releases into the next section by itself
 *    └ .ph-stage    sticky, 100vh
 *       └ .ph-blue   royal-blue scene: lighting, headline, floating ad cards, copy + CTAs
 *
 * Card layers (each owns one kind of motion so tweens never fight):
 *   .ph-card (entry) > .ph-card-fly (scroll) > .ph-card-float (idle float + mouse) > .ph-card-rot (static tilt)
 */

const CARD_IDS = ['left', 'right', 'center'] as const; // centre last so it paints on top

function AdCard({ id }: { id: (typeof CARD_IDS)[number] }) {
  const ad = ADS[id];
  const style = { '--ad-from': ad.from, '--ad-to': ad.to, '--ad-accent': ad.accent } as CSSProperties;
  return (
    <div className={`ph-card ph-card--${id}`} data-card={id}>
      <div className="ph-card-fly">
        <div className="ph-card-float">
          <div className="ph-card-rot">
            <div className="ad" style={style} role="img" aria-label={`Sample ${ad.venue.toLowerCase()} ad: ${ad.title}, ${ad.sub}`}>
              <i className="ad-orb ad-orb--a" />
              <i className="ad-orb ad-orb--b" />
              <i className="ad-stripes" />
              <span className="ad-venue">{ad.venue}</span>
              <b className="ad-title">{ad.title}</b>
              <em className="ad-sub">{ad.sub}</em>
              <span className="ad-cta">{ad.cta}</span>
              <span className="ad-sheen" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PinnedHero() {
  const rootRef = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  useFitHeadline(rootRef);
  useHeroScroll(rootRef, reduced);

  const style = {
    '--ph-blue': HERO_COLORS.blue,
    '--ph-blue-deep': HERO_COLORS.blueDeep,
    '--ph-pink': HERO_COLORS.pink,
    '--ph-violet': HERO_COLORS.violet,
    '--ph-font': HERO_FONT,
    '--ph-pin-d': PIN_VH.desktop,
    '--ph-pin-m': PIN_VH.mobile,
  } as CSSProperties;

  return (
    <section ref={rootRef} className={`ph-wrap ${reduced ? 'ph--static' : ''}`} id="top" tabIndex={-1} style={style}>
      <div className="ph-stage">
        <div className="ph-blue">
          <div className="ph-bg" aria-hidden="true">
            <i className="ph-glow ph-glow--a" />
            <i className="ph-glow ph-glow--b" />
            <i className="ph-glow ph-glow--c" />
            <i className="ph-grain" />
          </div>

          <Link to="/register" className="ph-announce">{COPY.announce}</Link>

          <h1 className="ph-h1" aria-label={COPY.h1}>
            <span className="ph-head" aria-hidden="true">
              {COPY.lines.map((line, n) => {
                const g = GHOST_LINES.indexOf(n);
                return (
                  <span key={line} className="ph-line" style={LINE_SHIFT[n] ? { transform: `translateX(${LINE_SHIFT[n]}vw)` } : undefined}>
                    <span className="ph-mask">
                      <span className="ph-inner">
                        {g >= 0 && <span className={`ph-ghost ph-ghost--${g === 0 ? 'a' : 'b'}`}>{line}</span>}
                        <span className="ph-text">
                          {line.split(' ').map((w, i, arr) => (
                            <Fragment key={`${w}-${i}`}>
                              <span className="ph-w">{w}</span>
                              {i < arr.length - 1 ? ' ' : null}
                            </Fragment>
                          ))}
                        </span>
                      </span>
                    </span>
                  </span>
                );
              })}
            </span>
          </h1>

          {CARD_IDS.map((id) => <AdCard key={id} id={id} />)}

          <div className="ph-bottom">
            <p className="ph-lead">{COPY.lead}</p>
            <div className="ph-ctas">
              <Link to="/register" className="ph-cta">{COPY.cta}</Link>
              <a href="#how" className="ph-cta ph-cta--ghost">{COPY.how}</a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
