import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, Check, Copy, FileBarChart, Hash, MapPin, ShieldCheck } from 'lucide-react';
import { BENTO_BARS, MAP_POINTS } from './data';
import { SectionHead } from './SectionHead';
import { prefersReducedMotion, useInView } from './motion';
import { LandIn, useLanded } from './kit';

/* ---------- Corner line art: strokes draw on view; a small idle loop runs while the card is hovered ---------- */
type ArtKind = 'screen' | 'shield' | 'calendar' | 'chart' | 'tag';
const ART: Record<ArtKind, { strokes: string[]; fills: string[] }> = {
  screen: {
    strokes: ['M8 12h48a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4Z', 'M24 56h16M32 48v8'],
    fills: ['M27 23.5v13l11-6.5-11-6.5Z'],
  },
  shield: {
    strokes: ['M32 5l22 8v16c0 14-9.5 24-22 30C19.5 53 10 43 10 29V13l22-8Z', 'M22 31l7 7 13-14'],
    fills: ['M32 11l16 6v12c0 10-6.8 17.6-16 22-9.2-4.4-16-12-16-22V17l16-6Z'],
  },
  calendar: {
    strokes: ['M10 14h44a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z', 'M6 26h52M20 8v10M44 8v10'],
    fills: ['M14 32h10v8H14zM27 32h10v8H27zM40 44h10v8H40z'],
  },
  chart: {
    strokes: ['M6 58h52', 'M8 46l14-12 10 8 16-18 10 6'],
    fills: ['M10 40h8v18h-8zM24 32h8v26h-8zM38 22h8v36h-8zM50 30h6v28h-6z'],
  },
  tag: {
    strokes: ['M6 30V10a4 4 0 0 1 4-4h20l28 28-24 24L6 30Z', 'M40 44l-8-8M34 50l-8-8'],
    fills: ['M18 18m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0'],
  },
};
function LineArt({ kind }: { kind: ArtKind }) {
  const [ref, seen] = useInView<SVGSVGElement>(0.4);
  const art = ART[kind];
  return (
    <svg ref={ref} viewBox="0 0 64 64" className={`bento-art bento-art-${kind} ${seen ? 'is-drawn' : ''}`} aria-hidden focusable="false">
      {art.fills.map((d, i) => <path key={`f${i}`} d={d} className="bento-art-fill" />)}
      {art.strokes.map((d, i) => <path key={`s${i}`} d={d} pathLength={1} className="bento-art-stroke" style={{ transitionDelay: `${i * 220}ms` }} />)}
    </svg>
  );
}

/** Shared card shell: rotating gradient border (hover), corner art, eyebrow + title + one-line description. */
function Card({ id, tone, art, icon, eyebrow, title, desc, children, className = '' }: {
  id: string; tone: string; art: ArtKind; icon: ReactNode; eyebrow: string; title: ReactNode; desc: string; children: ReactNode; className?: string;
}) {
  return (
    <article className={`lp-card lp-spot bento-card bento-${tone} ${className}`} aria-labelledby={id}>
      <span className="bento-ring" aria-hidden><i /></span>
      <LineArt kind={art} />
      <header className="bento-head">
        <p className="bento-eyebrow">{icon}{eyebrow}</p>
        <h3 id={id}>{title}</h3>
        <p className="bento-desc">{desc}</p>
      </header>
      <div className="bento-body">{children}</div>
    </article>
  );
}

/* ---------- Proof-of-play: bars grow in sequence once landed, hover/focus tooltip, 7D / 30D ---------- */
function ProofCard() {
  const [range, setRange] = useState<'7D' | '30D'>('7D');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const landed = useLanded();
  const seen = inView && landed;
  const bars = BENTO_BARS[range];
  const max = Math.max(...bars.map((b) => b.value)) * 1.08;
  const total = bars.reduce((a, b) => a + b.value, 0);

  return (
    <Card
      id="b-proof" tone="proof" art="chart" className="elb-dark"
      icon={<FileBarChart size={14} aria-hidden className="bento-ico" />} eyebrow="Reports"
      title={<>Proof-of-play <em>reports</em></>}
      desc="Every play is logged by the screen itself. Download it any time."
    >
      <div className="bento-chart-head">
        <p><strong className="lp-num">{total.toLocaleString('en-IN')}</strong> <span className="lp-label">plays · last {range === '7D' ? '7 days' : '30 days'}</span></p>
        <div className="lp-seg" role="group" aria-label="Report range">
          {(['7D', '30D'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => { setRange(r); setHover(null); }}>{r}</button>
          ))}
        </div>
      </div>
      <div ref={ref} className={`bento-bars ${seen ? 'is-in' : ''}`} key={range} role="list" aria-label={`Plays per ${range === '7D' ? 'day' : 'week'}`}>
        {bars.map((b, i) => (
          <div
            key={b.label}
            role="listitem"
            className={`bento-bar ${hover === i ? 'is-hover' : ''}`}
            tabIndex={0}
            aria-label={`${b.label}: ${b.value.toLocaleString('en-IN')} plays`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <span className="bento-bar-fill" style={{ height: `${(b.value / max) * 100}%`, transitionDelay: `${i * 90}ms` }}>
              <span className="bento-tip" aria-hidden>{b.value.toLocaleString('en-IN')}</span>
            </span>
            <small aria-hidden>{b.label}</small>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------- Approval: rows reveal one by one, ticks draw, LIVE chip pulses ---------- */
function Tick() {
  return (
    <svg className="bento-tick" viewBox="0 0 20 20" aria-hidden focusable="false">
      <circle cx="10" cy="10" r="8.5" pathLength={1} />
      <path d="M6 10.4l2.7 2.7L14 7.6" pathLength={1} />
    </svg>
  );
}
function ApprovalCard() {
  const [ref, inView] = useInView<HTMLOListElement>(0.5);
  const landed = useLanded();
  const seen = inView && landed;
  return (
    <Card
      id="b-approval" tone="approval" art="shield"
      icon={<ShieldCheck size={14} aria-hidden className="bento-ico" />} eyebrow="Review"
      title={<>Approval before going <em>live</em></>}
      desc="A real person checks every ad, so nothing airs by mistake."
    >
      <ol ref={ref} className={`bento-steps ${seen ? 'is-in' : ''}`} aria-label="Example ad status">
        <li style={{ ['--d' as string]: '0ms' }}><Tick /><span><b>Uploaded</b><small>summer-menu.mp4</small></span><time>09:12</time></li>
        <li style={{ ['--d' as string]: '450ms' }}><Tick /><span><b>Reviewed</b><small>by the ELB team</small></span><time>10:40</time></li>
        <li style={{ ['--d' as string]: '900ms' }} className="is-live"><span className="bento-live-ring" aria-hidden><span className="lp-live-dot" /></span><span><b>Live</b><small>on 4 screens</small></span><span className="lp-pill-live bento-live-chip">Live</span></li>
      </ol>
    </Card>
  );
}

/* ---------- Reach: contained map, labelled pins pop + pulse, dashed arcs, two ad chips ---------- */
const MAP_ARCS = ['M9 22 Q 26 10 44 38', 'M19 56 Q 30 50 40 66', 'M44 38 Q 50 52 40 66'];
function MapCard() {
  const live = MAP_POINTS.filter((p) => p.live).length;
  const landed = useLanded();
  const names = MAP_POINTS.map((p) => p.name).join(', ');
  return (
    <Card
      id="b-map" tone="map" art="screen" className={landed ? 'is-landed' : ''}
      icon={<MapPin size={14} aria-hidden className="bento-ico" />} eyebrow="Reach"
      title={<>Screens where <em>people</em> are</>}
      desc="Cafés, malls and busy streets near your customers."
    >
      <div className="bento-mapbox" role="img" aria-label={`Map of example screen locations: ${names}. ${live} of ${MAP_POINTS.length} live.`}>
        <svg className="bento-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 46 C 30 40, 50 56, 100 50" /><path d="M32 0 C 36 40, 26 70, 30 100" /><path d="M0 92 C 40 80, 70 92, 100 80" />
        </svg>
        <svg className="bento-arcs" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {MAP_ARCS.map((d, i) => <path key={d} d={d} style={{ transitionDelay: `${700 + i * 160}ms` }} />)}
        </svg>
        <span className="bento-chip bento-chip-a" aria-hidden><b>Brewed.</b><small>Café</small></span>
        <span className="bento-chip bento-chip-b" aria-hidden><b>Week free</b><small>Gym</small></span>
        {MAP_POINTS.map((p, i) => (
          <span key={p.name} className={`bento-pin ${p.live ? 'is-live' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%`, ['--i' as string]: i }} aria-hidden>
            <i />
            <span className="bento-pin-label">{p.name}</span>
          </span>
        ))}
      </div>
      <p className="bento-map-foot"><span className="lp-live-dot" aria-hidden /> {live} of {MAP_POINTS.length} screens live near you</p>
    </Card>
  );
}

/* ---------- Schedule: once landed, M–F select one after another and two time slots toggle on ---------- */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = ['7–11am', '12–3pm', '5–10pm'];
const FINAL_DAYS = [true, true, true, true, true, false, false];
const FINAL_HOURS = ['7–11am', '5–10pm'];
function ScheduleCard() {
  const landed = useLanded();
  const still = prefersReducedMotion();
  const [days, setDays] = useState<boolean[]>(() => (still ? FINAL_DAYS : DAYS.map(() => false)));
  const [hours, setHours] = useState<string[]>(() => (still ? FINAL_HOURS : []));
  const touched = useRef(still);
  useEffect(() => {
    if (!landed || touched.current) return;
    const timers: number[] = [];
    FINAL_DAYS.forEach((on, i) => {
      if (on) timers.push(window.setTimeout(() => { if (!touched.current) setDays((ds) => ds.map((v, j) => (j === i ? true : v))); }, i * 170));
    });
    FINAL_HOURS.forEach((h, i) => {
      timers.push(window.setTimeout(() => { if (!touched.current) setHours((hs) => (hs.includes(h) ? hs : [...hs, h])); }, 1000 + i * 320));
    });
    timers.push(window.setTimeout(() => { touched.current = true; }, 1800));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [landed]);
  const count = days.filter(Boolean).length;
  const toggleHour = (h: string) => { touched.current = true; setHours((hs) => (hs.includes(h) ? hs.filter((x) => x !== h) : [...hs, h])); };
  return (
    <Card
      id="b-sched" tone="schedule" art="calendar"
      icon={<CalendarClock size={14} aria-hidden className="bento-ico" />} eyebrow="Schedule"
      title={<>Your dates, your <em>hours</em></>}
      desc="Pick the days and hours your ad should run."
    >
      <div className="bento-days" role="group" aria-label="Days your ad runs">
        {DAYS.map((d, i) => (
          <button key={d} type="button" aria-pressed={days[i]} aria-label={d} onClick={() => { touched.current = true; setDays((ds) => ds.map((v, j) => (j === i ? !v : v))); }}>
            {d[0]}
          </button>
        ))}
      </div>
      <div className="bento-hours" role="group" aria-label="Hours your ad runs">
        {HOURS.map((h) => (
          <button key={h} type="button" aria-pressed={hours.includes(h)} onClick={() => toggleHour(h)}>
            <Check size={13} strokeWidth={2.6} aria-hidden className="bento-hour-tick" />{h}
          </button>
        ))}
      </div>
      <p className="bento-sched-sum lp-mono" aria-live="polite">{count} day{count === 1 ? '' : 's'} · {hours.length} time slot{hours.length === 1 ? '' : 's'}</p>
    </Card>
  );
}

/* ---------- Reference: code types in with a blinking caret; Copy shows "Copied" ---------- */
const REF = 'ELB-CAFE-014';
function ReferenceCard() {
  const [ref, inView] = useInView<HTMLDivElement>(0.6);
  const landed = useLanded();
  const seen = inView && landed;
  const [n, setN] = useState(() => (prefersReducedMotion() ? REF.length : 0));
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!seen || n >= REF.length) return;
    const t = window.setTimeout(() => setN((v) => v + 1), 75);
    return () => window.clearTimeout(t);
  }, [seen, n]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(REF); } catch { /* clipboard unavailable: still show feedback */ }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <Card
      id="b-ref" tone="ref" art="tag"
      icon={<Hash size={14} aria-hidden className="bento-ico" />} eyebrow="Reference"
      title={<>A reference for every <em>ad</em></>}
      desc="Campaigns, creatives and invoices always match up."
    >
      <div ref={ref} className="bento-code">
        <div className="bento-code-bar" aria-hidden><i /><i /><i /><span>ad.ref</span></div>
        <div className="bento-code-body">
          <code><span className="tok-k">ref</span> <span className="tok-p">=</span> <span className="tok-s">"{REF.slice(0, n)}<span className="bento-caret" aria-hidden />"</span></code>
          <button type="button" className={`bento-copy ${copied ? 'is-copied' : ''}`} onClick={copy} aria-label={copied ? 'Copied' : `Copy reference ${REF}`}>
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </Card>
  );
}

/**
 * Why ELB: two rows of equal-height cards. Proof lands from the left, Approval from the right,
 * the three lower cards from the bottom with alternating tilts (110ms stagger, spring 120/16).
 * Row-one drifts are smaller than row two, so scroll parallax only ever widens the row gap.
 */
export function Bento() {
  return (
    <section className="lp-section lp-why" id="why" aria-labelledby="why-title">
      <div className="lp-container">
        <SectionHead
          id="why-title"
          eyebrow="Why ELB"
          align="left"
          title={<>Real screens. Real <em>proof.</em></>}
          intro="Everything you need to run screen campaigns with confidence, without the guesswork of traditional outdoor ads."
        />
        <div className="bento">
          <LandIn from="left" className="bento-slot bento-slot-proof" drift={8}><ProofCard /></LandIn>
          <LandIn from="right" index={1} className="bento-slot bento-slot-approval" drift={10}><ApprovalCard /></LandIn>
          <LandIn from="bottom" index={2} tilt={-2} className="bento-slot bento-slot-map" drift={14}><MapCard /></LandIn>
          <LandIn from="bottom" index={3} tilt={2} className="bento-slot bento-slot-schedule" drift={12}><ScheduleCard /></LandIn>
          <LandIn from="bottom" index={4} tilt={-2} className="bento-slot bento-slot-ref" drift={16}><ReferenceCard /></LandIn>
        </div>
      </div>
    </section>
  );
}
