/**
 * Lazy-loaded decorative broadcast SVG graphics for the hero background:
 * 3 concentric broadcast rings behind the TV, thin signal arcs, and tiny "+" / dot markers.
 * Kept subtle (< 20% opacity) and pure transform/opacity for 60fps.
 */
export default function HeroGraphicsSvg() {
  return (
    <svg
      className="lp-hero-svg"
      viewBox="0 0 1440 820"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {/* Concentric broadcast rings centered behind the TV on the right half */}
      <g className="lp-hero-rings" transform="translate(1010 385)">
        <circle className="lp-ring-wave lp-ring-1" r="140" stroke="url(#elb-ring-grad)" strokeWidth="1.2" />
        <circle className="lp-ring-wave lp-ring-2" r="140" stroke="url(#elb-ring-grad)" strokeWidth="1.2" />
        <circle className="lp-ring-wave lp-ring-3" r="140" stroke="url(#elb-ring-grad)" strokeWidth="1.2" />
        <circle r="210" stroke="rgba(187, 163, 247, 0.12)" strokeWidth="1" strokeDasharray="4 8" />
        <circle r="310" stroke="rgba(187, 163, 247, 0.08)" strokeWidth="1" strokeDasharray="2 10" />
      </g>

      {/* Thin signal arcs */}
      <g className="lp-hero-arcs" stroke="rgba(216, 196, 255, 0.16)" strokeWidth="1">
        <path d="M 790 120 A 260 260 0 0 1 1240 165" strokeDasharray="6 10" />
        <path d="M 1180 590 A 240 240 0 0 1 780 650" strokeDasharray="3 9" />
        <path d="M 85 520 Q 320 430 560 560" strokeOpacity="0.1" />
      </g>

      {/* Tiny floating "+" and dot markers */}
      <g className="lp-hero-markers" stroke="rgba(233, 221, 255, 0.18)" strokeWidth="1.4" strokeLinecap="round">
        <g className="lp-marker lp-marker-1" transform="translate(140 160)">
          <path d="M-5 0H5M0 -5V5" />
        </g>
        <g className="lp-marker lp-marker-2" transform="translate(590 140)">
          <path d="M-4 0H4M0 -4V4" />
        </g>
        <g className="lp-marker lp-marker-3" transform="translate(1320 190)">
          <path d="M-5 0H5M0 -5V5" />
        </g>
        <g className="lp-marker lp-marker-4" transform="translate(650 670)">
          <path d="M-4 0H4M0 -4V4" />
        </g>
        <g className="lp-marker lp-marker-5" transform="translate(1350 610)">
          <path d="M-5 0H5M0 -5V5" />
        </g>
        <circle className="lp-marker lp-marker-2" cx="240" cy="640" r="2.2" fill="rgba(110, 231, 183, 0.18)" stroke="none" />
        <circle className="lp-marker lp-marker-4" cx="760" cy="230" r="2" fill="rgba(216, 196, 255, 0.18)" stroke="none" />
        <circle className="lp-marker lp-marker-1" cx="1260" cy="480" r="2.5" fill="rgba(187, 163, 247, 0.18)" stroke="none" />
      </g>

      <defs>
        <linearGradient id="elb-ring-grad" x1="-140" y1="-140" x2="140" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BBA3F7" stopOpacity="0.18" />
          <stop offset="50%" stopColor="#6EE7B7" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#D8C4FF" stopOpacity="0.12" />
        </linearGradient>
      </defs>
    </svg>
  );
}
