import { motion } from 'framer-motion';
import type { TvAd } from './data';
import { useTween } from './motion';

function SalonArt({ active, reduced }: { active: boolean; reduced: boolean }) {
  const draw = reduced
    ? { strokeDashoffset: 0, opacity: 1 }
    : active
      ? { strokeDashoffset: 0, opacity: 1 }
      : { strokeDashoffset: 1, opacity: 0.2 };

  return (
    <svg className="tv-art-svg" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      {/* Abstract flowing hair-wave curves */}
      <motion.path
        d="M14 114 C 44 68, 78 122, 114 70 C 134 42, 156 46, 170 28"
        pathLength={1}
        strokeDasharray="1"
        stroke="rgba(251, 207, 232, 0.35)"
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 1, opacity: 0 }}
        animate={draw}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M22 132 C 56 88, 92 136, 128 86 C 148 60, 160 66, 174 52"
        pathLength={1}
        strokeDasharray="1"
        stroke="rgba(249, 168, 212, 0.5)"
        strokeWidth="2"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 1, opacity: 0 }}
        animate={draw}
        transition={{ duration: 1.0, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Stylized salon scissors */}
      <g className="tv-art-scissors">
        <motion.path
          d="M52 46 L130 92"
          pathLength={1}
          strokeDasharray="1"
          stroke="#FBCFE8"
          strokeWidth="3"
          strokeLinecap="round"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.15 }}
        />
        <motion.path
          d="M54 90 L132 42"
          pathLength={1}
          strokeDasharray="1"
          stroke="#FDF2F8"
          strokeWidth="3"
          strokeLinecap="round"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.2 }}
        />
        <motion.circle
          cx="44"
          cy="41"
          r="11"
          pathLength={1}
          strokeDasharray="1"
          stroke="#FBCFE8"
          strokeWidth="2.6"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.5, delay: 0.25 }}
        />
        <motion.circle
          cx="44"
          cy="94"
          r="11"
          pathLength={1}
          strokeDasharray="1"
          stroke="#FDF2F8"
          strokeWidth="2.6"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.5, delay: 0.3 }}
        />
        <circle cx="88" cy="67" r="2.8" fill="#F9A8D4" />
      </g>

      {/* Comb silhouette */}
      <motion.path
        d="M114 116 L160 116 M120 116 V104 M128 116 V104 M136 116 V104 M144 116 V104 M152 116 V104"
        pathLength={1}
        strokeDasharray="1"
        stroke="rgba(253, 242, 248, 0.72)"
        strokeWidth="2.2"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 1, opacity: 0 }}
        animate={draw}
        transition={{ duration: 0.8, delay: 0.3 }}
      />
    </svg>
  );
}

function CafeArt({ active, reduced }: { active: boolean; reduced: boolean }) {
  const draw = reduced
    ? { strokeDashoffset: 0, opacity: 1 }
    : active
      ? { strokeDashoffset: 0, opacity: 1 }
      : { strokeDashoffset: 1, opacity: 0.2 };

  return (
    <svg className="tv-art-svg" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="tv-cafe-cup-clip">
          <path d="M48 64 H120 L114 112 C112 124, 100 132, 84 132 C68 132, 56 124, 54 112 Z" />
        </clipPath>
        <linearGradient id="tv-cafe-brew" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.9" />
          <stop offset="30%" stopColor="#D97706" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#78350F" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Cup fill animation clipped inside mug */}
      <g clipPath="url(#tv-cafe-cup-clip)">
        <rect
          className={`tv-cafe-liquid ${active && !reduced ? 'is-filling' : ''}`}
          x="44"
          y="64"
          width="80"
          height="72"
          fill="url(#tv-cafe-brew)"
        />
      </g>

      {/* Cup outline + saucer + handle */}
      <motion.path
        d="M48 64 H120 L114 112 C112 124, 100 132, 84 132 C68 132, 56 124, 54 112 Z"
        pathLength={1}
        strokeDasharray="1"
        stroke="#FEF3C7"
        strokeWidth="2.8"
        strokeLinejoin="round"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={draw}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M119 72 C137 72, 139 98, 117 101"
        pathLength={1}
        strokeDasharray="1"
        stroke="#FDE68A"
        strokeWidth="2.8"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={draw}
        transition={{ duration: 0.6, delay: 0.2 }}
      />
      <motion.path
        d="M36 137 H132"
        pathLength={1}
        strokeDasharray="1"
        stroke="rgba(254, 243, 199, 0.72)"
        strokeWidth="2.6"
        strokeLinecap="round"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={draw}
        transition={{ duration: 0.6, delay: 0.25 }}
      />

      {/* Animated steam curls */}
      <path
        className="tv-steam tv-steam-1"
        d="M66 53 C61 44, 71 36, 66 26"
        stroke="#FDE68A"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        className="tv-steam tv-steam-2"
        d="M84 51 C79 40, 89 32, 84 20"
        stroke="#FEF3C7"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        className="tv-steam tv-steam-3"
        d="M102 53 C97 44, 107 36, 102 26"
        stroke="#FDE68A"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function GymArt({ active, reduced }: { active: boolean; reduced: boolean }) {
  const members = useTween(248, active, 1300);
  const draw = reduced
    ? { strokeDashoffset: 0, opacity: 1 }
    : active
      ? { strokeDashoffset: 0, opacity: 1 }
      : { strokeDashoffset: 1, opacity: 0.2 };

  return (
    <div className="tv-art-gym-wrap">
      <svg className="tv-art-svg" viewBox="0 0 180 120" fill="none" aria-hidden="true">
        {/* Dumbbell line art */}
        <motion.path
          d="M42 46 H138"
          pathLength={1}
          strokeDasharray="1"
          stroke="#A7F3D0"
          strokeWidth="3.5"
          strokeLinecap="round"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.6 }}
        />
        <motion.rect
          x="30"
          y="28"
          width="12"
          height="36"
          rx="4"
          pathLength={1}
          strokeDasharray="1"
          stroke="#6EE7B7"
          strokeWidth="2.6"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.1 }}
        />
        <motion.rect
          x="18"
          y="34"
          width="10"
          height="24"
          rx="3"
          pathLength={1}
          strokeDasharray="1"
          stroke="rgba(167, 243, 208, 0.7)"
          strokeWidth="2.2"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.15 }}
        />
        <motion.rect
          x="138"
          y="28"
          width="12"
          height="36"
          rx="4"
          pathLength={1}
          strokeDasharray="1"
          stroke="#6EE7B7"
          strokeWidth="2.6"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.1 }}
        />
        <motion.rect
          x="152"
          y="34"
          width="10"
          height="24"
          rx="3"
          pathLength={1}
          strokeDasharray="1"
          stroke="rgba(167, 243, 208, 0.7)"
          strokeWidth="2.2"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 0.65, delay: 0.15 }}
        />

        {/* ECG pulse line */}
        <motion.path
          d="M14 96 H46 L58 80 L70 110 L84 68 L96 102 L108 90 L118 96 H166"
          pathLength={1}
          strokeDasharray="1"
          stroke="#34D399"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? false : { strokeDashoffset: 1 }}
          animate={draw}
          transition={{ duration: 1.0, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="tv-gym-metric" aria-hidden="true">
        <strong>{Math.round(members)}</strong>
        <span>members this month</span>
      </div>
    </div>
  );
}

function ClinicArt({ active, reduced }: { active: boolean; reduced: boolean }) {
  const draw = reduced
    ? { strokeDashoffset: 0, opacity: 1 }
    : active
      ? { strokeDashoffset: 0, opacity: 1 }
      : { strokeDashoffset: 1, opacity: 0.2 };

  return (
    <svg className="tv-art-svg" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      {/* Heart outline */}
      <motion.path
        d="M90 122 C90 122 36 88 36 52 C36 35 49 24 64 24 C75 24 84 31 90 40 C96 31 105 24 116 24 C131 24 144 35 144 52 C144 88 90 122 90 122 Z"
        pathLength={1}
        strokeDasharray="1"
        stroke="rgba(186, 230, 253, 0.85)"
        strokeWidth="2.8"
        strokeLinejoin="round"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={draw}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Heartbeat trace across center */}
      <motion.path
        d="M20 72 H60 L72 52 L84 92 L96 44 L108 82 L116 72 H160"
        pathLength={1}
        strokeDasharray="1"
        stroke="#38BDF8"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { strokeDashoffset: 1 }}
        animate={draw}
        transition={{ duration: 1.0, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      />
      <circle className="tv-clinic-pulse" cx="116" cy="72" r="4" fill="#BAE6FD" />
    </svg>
  );
}

export default function HeroTvSceneArt({
  ad,
  active,
  reduced,
}: {
  ad: TvAd;
  active: boolean;
  reduced: boolean;
}) {
  if (ad.id === 'salon') return <SalonArt active={active} reduced={reduced} />;
  if (ad.id === 'cafe') return <CafeArt active={active} reduced={reduced} />;
  if (ad.id === 'gym') return <GymArt active={active} reduced={reduced} />;
  return <ClinicArt active={active} reduced={reduced} />;
}
