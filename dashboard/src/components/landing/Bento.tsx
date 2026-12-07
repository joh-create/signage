import { useEffect, useState } from 'react';
import { CalendarClock, Check, CheckCircle2, Copy, FileBarChart, Hash, MapPin, ShieldCheck } from 'lucide-react';
import { BENTO_BARS, MAP_POINTS } from './data';
import { SectionHead } from './SectionHead';
import { prefersReducedMotion, useInView } from './motion';

/* ---------- Proof-of-play: animated bars, tooltip, 7D / 30D ---------- */
function ProofCard() {
  const [range, setRange] = useState<'7D' | '30D'>('7D');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, seen] = useInView<HTMLDivElement>(0.35);
  const bars = BENTO_BARS[range];
  const max = Math.max(...bars.map((b) => b.value)) * 1.08;
  const total = bars.reduce((a, b) => a + b.value, 0);

  return (
    <article className="lp-card lp-spot bento-proof elb-dark lp-reveal" aria-labelledby="b-proof">
      <div className="bento-top">
        <p className="lp-label"><FileBarChart size={14} aria-hidden className="bento-ico" /> Reports</p>
        <div className="lp-seg" role="group" aria-label="Report range">
          {(['7D', '30D'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => { setRange(r); setHover(null); }}>{r}</button>
          ))}
        </div>
      </div>
      <h3 id="b-proof">Proof-of-play <em>reports</em></h3>
      <p>Every play is recorded by the screen itself. See plays by day, ad or screen and download the report whenever you need it.</p>
      <div className="bento-chart-head">
        <strong className="lp-num">{total.toLocaleString('en-IN')}</strong>
        <span className="lp-label">plays · last {range === '7D' ? '7 days' : '30 days'}</span>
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
            <span className="bento-bar-fill" style={{ height: `${(b.value / max) * 100}%`, transitionDelay: `${i * 70}ms` }}>
              <span className="bento-tip" aria-hidden>{b.value.toLocaleString('en-IN')}</span>
            </span>
            <small aria-hidden>{b.label}</small>
          </div>
        ))}
      </div>
    </article>
  );
}

/* ---------- Approval: steps tick in one by one, LIVE pulses ---------- */
function ApprovalCard() {
  const [ref, seen] = useInView<HTMLOListElement>(0.5);
  return (
    <article className="lp-card lp-spot bento-approval lp-reveal" aria-labelledby="b-approval">
      <p className="lp-label"><ShieldCheck size={14} aria-hidden className="bento-ico" /> Review</p>
      <h3 id="b-approval">Approval before going <em>live</em></h3>
      <p>A real person checks every ad, so nothing airs by mistake.</p>
      <ol ref={ref} className={`bento-steps ${seen ? 'is-in' : ''}`} aria-label="Example ad status">
        <li style={{ ['--d' as string]: '0ms' }}><CheckCircle2 size={18} aria-hidden /><span><b>Uploaded</b><small>summer-menu.mp4</small></span><time>09:12</time></li>
        <li style={{ ['--d' as string]: '450ms' }}><CheckCircle2 size={18} aria-hidden /><span><b>Reviewed</b><small>by the ELB team</small></span><time>10:40</time></li>
        <li style={{ ['--d' as string]: '900ms' }} className="is-live"><span className="bento-live-ring" aria-hidden><span className="lp-live-dot" /></span><span><b>Live</b><small>on 4 screens</small></span><span className="lp-pill-live">Live</span></li>
      </ol>
    </article>
  );
}

/* ---------- Map: stylised dot grid with pulsing live screens ---------- */
function MapCard() {
  const live = MAP_POINTS.filter((p) => p.live).length;
  return (
    <article className="lp-card lp-spot bento-map lp-reveal" aria-labelledby="b-map">
      <p className="lp-label"><MapPin size={14} aria-hidden className="bento-ico" /> Reach</p>
      <h3 id="b-map">Screens where people <em>are</em></h3>
      <div className="bento-mapbox" role="img" aria-label={`Map of example screen locations: ${live} of ${MAP_POINTS.length} live`}>
        <svg className="bento-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40 C 30 36, 50 52, 100 46" /><path d="M38 0 C 42 40, 30 70, 36 100" /><path d="M0 80 C 40 70, 70 82, 100 70" />
        </svg>
        {MAP_POINTS.map((p, i) => (
          <span key={p.name} className={`bento-pin ${p.live ? 'is-live' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${i * 300}ms` }} title={p.name} />
        ))}
      </div>
      <p className="bento-map-foot"><span className="lp-live-dot" aria-hidden /> {live} of {MAP_POINTS.length} screens live near you</p>
    </article>
  );
}

/* ---------- Schedule: selectable days + hour chips ---------- */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = ['7–11am', '12–3pm', '5–10pm'];
function ScheduleCard() {
  const [days, setDays] = useState<boolean[]>([true, true, true, true, true, false, false]);
  const [hours, setHours] = useState<string[]>(['7–11am', '5–10pm']);
  const count = days.filter(Boolean).length;
  const toggleHour = (h: string) => setHours((hs) => (hs.includes(h) ? hs.filter((x) => x !== h) : [...hs, h]));
  return (
    <article className="lp-card lp-spot bento-schedule lp-reveal" aria-labelledby="b-sched">
      <p className="lp-label"><CalendarClock size={14} aria-hidden className="bento-ico" /> Schedule</p>
      <h3 id="b-sched">Your dates, your <em>hours</em></h3>
      <div className="bento-days" role="group" aria-label="Days your ad runs">
        {DAYS.map((d, i) => (
          <button key={d} type="button" aria-pressed={days[i]} aria-label={d} onClick={() => setDays((ds) => ds.map((v, j) => (j === i ? !v : v)))}>
            {d[0]}
          </button>
        ))}
      </div>
      <div className="bento-hours" role="group" aria-label="Hours your ad runs">
        {HOURS.map((h) => (
          <button key={h} type="button" aria-pressed={hours.includes(h)} onClick={() => toggleHour(h)}>
            {hours.includes(h) && <Check size={13} strokeWidth={2.6} aria-hidden />}{h}
          </button>
        ))}
      </div>
      <p className="bento-sched-sum lp-mono" aria-live="polite">{count} day{count === 1 ? '' : 's'} · {hours.length} time slot{hours.length === 1 ? '' : 's'}</p>
    </article>
  );
}

/* ---------- Reference: typed code + copy ---------- */
const REF = 'ELB-CAFE-014';
function ReferenceCard() {
  const [ref, seen] = useInView<HTMLDivElement>(0.6);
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
    <article className="lp-card lp-spot bento-ref lp-reveal" aria-labelledby="b-ref">
      <p className="lp-label"><Hash size={14} aria-hidden className="bento-ico" /> Reference</p>
      <h3 id="b-ref">A reference for every <em>ad</em></h3>
      <p>Campaigns, creatives and invoices always match up.</p>
      <div ref={ref} className="bento-code">
        <div className="bento-code-bar" aria-hidden><i /><i /><i /><span>ad.ref</span></div>
        <div className="bento-code-body">
          <code><span className="tok-k">ref</span> <span className="tok-p">=</span> <span className="tok-s">"{REF.slice(0, n)}<span className="bento-caret" aria-hidden />"</span></code>
          <button type="button" className="bento-copy" onClick={copy} aria-label={copied ? 'Copied' : `Copy reference ${REF}`}>
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

/** Why ELB: 12-column bento with varied spans, surfaces and content types. */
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
          <ProofCard />
          <ApprovalCard />
          <MapCard />
          <ScheduleCard />
          <ReferenceCard />
        </div>
      </div>
    </section>
  );
}
