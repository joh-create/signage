import { useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { HeroTv } from './HeroTv';
import { TV_ADS } from './data';
import { EASE_OUT, Parallax } from './kit';
import { usePrefersReducedMotion } from './motion';

/**
 * Hero composition: one large TV in the middle with three satellite screens in an arc
 * (billboard top-left, mall kiosk mid-left, café wall screen top-right), thin dashed signal
 * lines, and three glass cards (rendered inside HeroTv). Kept deliberately clean: no rings,
 * sparkles or travelling dots. Layers: glow + grid · lines · satellites · TV.
 */

interface MiniAd { bg: string; line1: string; line2: string; tag: string }
interface PlacementSpec { id: 'billboard' | 'cafe' | 'kiosk'; label: string; ads: MiniAd[]; pos: CSSProperties; hub: [number, number]; tv: number; tip: string }

const PLACEMENTS: PlacementSpec[] = [
  {
    id: 'billboard',
    label: 'Highway billboard',
    tv: 2,
    tip: 'Billboard · Ring Road · 1,204 plays today',
    hub: [14, 15],
    pos: { left: '0%', top: '0%', width: '24%' },
    ads: [
      { bg: 'linear-gradient(135deg,#7c3aed,#c026d3)', line1: 'Big sale', line2: 'This weekend', tag: '−40%' },
      { bg: 'linear-gradient(135deg,#0ea5e9,#6366f1)', line1: 'New store', line2: 'Now open', tag: 'Map' },
      { bg: 'linear-gradient(135deg,#f59e0b,#ef4444)', line1: 'Hot deals', line2: 'Every day', tag: 'Shop' },
    ],
  },
  {
    id: 'cafe',
    label: 'Café wall screen',
    tv: 1,
    tip: 'Café · Main Street · 412 plays today',
    hub: [106, 15],
    pos: { right: '0%', top: '0%', width: '21%' },
    ads: [
      { bg: 'linear-gradient(135deg,#b45309,#78350f)', line1: 'Cold brew', line2: '7 to 11am', tag: '₹99' },
      { bg: 'linear-gradient(135deg,#db2777,#7c3aed)', line1: 'Fresh bakes', line2: 'Daily', tag: 'New' },
      { bg: 'linear-gradient(135deg,#059669,#065f46)', line1: 'Green tea', line2: 'Buy 1 get 1', tag: 'Try' },
    ],
  },
  {
    id: 'kiosk',
    label: 'Mall kiosk',
    tv: 3,
    tip: 'Kiosk · City Mall · 688 plays today',
    hub: [7, 54],
    pos: { left: '0%', top: '43%', width: '8%' },
    ads: [
      { bg: 'linear-gradient(180deg,#10b981,#065f46)', line1: 'Gym', line2: 'Week free', tag: 'Join' },
      { bg: 'linear-gradient(180deg,#8b5cf6,#4c1d95)', line1: 'Salon', line2: '30% off', tag: 'Book' },
      { bg: 'linear-gradient(180deg,#0ea5e9,#075985)', line1: 'Clinic', line2: 'Check-up', tag: 'Visit' },
    ],
  },
];

const TV_HUB: [number, number] = [62, 50];

function MiniScreen({ ads }: { ads: MiniAd[] }) {
  return (
    <span className="sc-screen">
      {ads.map((a, i) => (
        <span key={a.line1} className="sc-slide" style={{ background: a.bg, animationDelay: `${-i * 3}s` }}>
          <b>{a.line1}</b>
          <small>{a.line2}</small>
          <i>{a.tag}</i>
        </span>
      ))}
      <span className="sc-flash" />
    </span>
  );
}

/** Line-art structure for each placement; the screen sits in an absolutely placed slot. */
function PlacementArt({ id }: { id: PlacementSpec['id'] }) {
  switch (id) {
    case 'billboard':
      return (
        <svg viewBox="0 0 200 150" className="sc-art">
          <rect x="4" y="4" width="192" height="104" rx="6" />
          <path d="M60 108v40M140 108v40M48 148h24M128 148h24M60 122h80" />
          <path d="M30 4V0M100 4V0M170 4V0" className="sc-lamp" />
        </svg>
      );
    case 'cafe':
      return (
        <svg viewBox="0 0 200 160" className="sc-art">
          <path d="M6 30 L20 6 H180 L194 30 Z" />
          <path d="M6 30 q12 10 24 0 q12 10 24 0 q12 10 24 0 q12 10 24 0 q12 10 24 0 q12 10 24 0 q12 10 24 0 q12 10 24 0" />
          <rect x="22" y="44" width="156" height="96" rx="6" />
          <path d="M0 156h200" />
        </svg>
      );
    case 'kiosk':
      return (
        <svg viewBox="0 0 100 220" className="sc-art">
          <rect x="8" y="4" width="84" height="170" rx="10" />
          <path d="M30 174v30M70 174v30M16 204h68a6 6 0 0 1 6 6v6H10v-6a6 6 0 0 1 6-6Z" />
        </svg>
      );
  }
}

/** Quadratic arc from the TV hub to a placement hub (scene units 0..120 × 0..100). */
function arc([x2, y2]: [number, number]) {
  const [x1, y1] = TV_HUB;
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 16;
  return `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`;
}

export function HeroScene({ active }: { active: boolean }) {
  const reduced = usePrefersReducedMotion();
  const anim = !reduced;
  const [select, setSelect] = useState<{ idx: number; n: number } | undefined>();
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <div className={`sc ${active ? "" : "is-paused"}`}>
      {/* 1 · back glow + faint grid */}
      <Parallax depth={8} speed={30} className="sc-layer sc-back">
        <span className="sc-glow sc-glow-a" />
        <span className="sc-glow sc-glow-b" />
        <span className="sc-grid" />
      </Parallax>

      {/* 5 · signal arcs (behind placements so lines tuck under frames) */}
      <Parallax depth={18} speed={90} className="sc-layer">
        <svg className="sc-arcs" viewBox="0 0 120 100" preserveAspectRatio="none">
          {PLACEMENTS.map((p, i) => {
            const d = arc(p.hub);
            return (
              <g key={p.id} className={`sc-arc sc-arc-${p.id}`}>
                <motion.path
                  d={d}
                  className="sc-arc-base"
                  vectorEffect="non-scaling-stroke"
                  pathLength={1}
                  strokeDasharray="1"
                  initial={anim ? { strokeDashoffset: 1, opacity: 0 } : false}
                  animate={{ strokeDashoffset: 0, opacity: 1 }}
                  transition={{ duration: 0.8, delay: 1.35 + i * 0.12, ease: EASE_OUT }}
                />
              </g>
            );
          })}
        </svg>
      </Parallax>

      {/* 3 · screen placements */}
      {PLACEMENTS.map((p, i) => (
        <Parallax key={p.id} depth={14 + i * 2} speed={80 + i * 10} decorative={false} className={`sc-place sc-place-${p.id}`} style={p.pos}>
          <motion.button
            type="button"
            data-cursor="View"
            className={`sc-place-inner ${picked === p.id ? 'is-picked' : ''}`}
            aria-label={`${p.tip}. Show the ${TV_ADS[p.tv].brand} ad on the main screen`}
            onClick={() => { setSelect((s) => ({ idx: p.tv, n: (s?.n ?? 0) + 1 })); setPicked(p.id); }}
            initial={anim ? { opacity: 0, scale: 0.92, y: 10 } : false}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.6 + i * 0.18, ease: EASE_OUT }}
            style={{ ['--flash-delay' as string]: `${0.75 + i * 0.18}s` }}
          >
            <span className={`sc-drift sc-drift-${i}`}>
              <PlacementArt id={p.id} />
              <MiniScreen ads={p.ads} />
              <span className="sc-live" aria-hidden><span className="sc-live-dot" />LIVE</span>
              <span className="sc-label" aria-hidden>{p.label}</span>
            </span>
            <span className="sc-tip lp-mono" aria-hidden><span className="lp-live-dot" />{p.tip}</span>
          </motion.button>
        </Parallax>
      ))}

      {/* 4 + 6 · focal TV with its glass cards (keeps its own tilt + controls) */}
      <Parallax depth={22} speed={40} decorative={false} className="sc-tv">
        <HeroTv select={select} />
      </Parallax>

    </div>
  );
}
