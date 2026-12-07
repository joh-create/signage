import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Activity, CalendarDays, Clock, Download, Filter, Monitor, Radio, TrendingUp } from 'lucide-react';
import { DASH_DATA, FEED_ADS, FEED_SCREENS, NETWORK_HEALTH, PLAYS_BY_SCREEN, type Range } from './data';
import { Sparkline, prefersReducedMotion, smoothPath, useInView, useInterval, useTween } from './motion';

const RANGES: Range[] = ['7D', '14D', '30D'];
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

function Kpi({ label, value, delta, spark, active, icon: Icon }: { label: string; value: number; delta?: number; spark: number[]; active: boolean; icon: typeof Radio }) {
  const v = useTween(value, active, 1100);
  return (
    <div className="dash-kpi">
      <span className="dash-kpi-top"><span>{label}</span><Icon size={14} aria-hidden /></span>
      <strong className="lp-num">{fmt(v)}</strong>
      <span className="dash-kpi-foot">
        {delta !== undefined && <span className="dash-delta">+{delta}%</span>}
        <Sparkline data={spark} width={72} height={22} />
      </span>
    </div>
  );
}

/* ---------- Main area chart with crosshair + tooltip (pointer + arrow keys) ---------- */
const W = 640;
const H = 220;
const PAD = { l: 36, r: 12, t: 16, b: 26 };
function AreaChart({ labels, data, active }: { labels: string[]; data: number[]; active: boolean }) {
  const [idx, setIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const max = Math.ceil((Math.max(...data) * 1.15) / 100) * 100;
  const x = (i: number) => PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const pts = data.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smoothPath(pts);
  const area = `${line} L${x(data.length - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`;
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  const every = Math.ceil(data.length / 7);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (data.length - 1));
    setIdx(Math.max(0, Math.min(data.length - 1, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setIdx((c) => Math.max(0, Math.min(data.length - 1, (c ?? (e.key === 'ArrowRight' ? -1 : data.length)) + (e.key === 'ArrowRight' ? 1 : -1))));
    }
    if (e.key === 'Escape') setIdx(null);
  };
  const peak = data.indexOf(Math.max(...data));

  return (
    <div className="dash-chart-wrap">
      <svg
        ref={svgRef}
        className={`dash-chart ${active ? 'is-in' : ''}`}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        tabIndex={0}
        aria-label={`Plays per day, ${labels[0]} to ${labels[labels.length - 1]}. Peak ${fmt(data[peak])} on ${labels[peak]}. Use arrow keys to read each day.`}
        onPointerMove={onMove}
        onPointerLeave={() => setIdx(null)}
        onKeyDown={onKey}
        onBlur={() => setIdx(null)}
      >
        <defs>
          <linearGradient id="dash-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9b7af1" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#9b7af1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="dash-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#bba3f7" />
            <stop offset="100%" stopColor="#e9ddff" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t} className="dash-grid">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
            <text x={PAD.l - 8} y={y(t) + 3} textAnchor="end">{t >= 1000 ? `${t / 1000}k` : t}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % every === 0 || i === labels.length - 1) && (
          <text key={l} className="dash-xl" x={x(i)} y={H - 6} textAnchor="middle">{l}</text>
        ))}
        <path className="dash-area" d={area} fill="url(#dash-fill)" />
        <path className="dash-line" d={line} stroke="url(#dash-stroke)" pathLength={1} />
        {idx !== null && (
          <g className="dash-cross">
            <line x1={x(idx)} x2={x(idx)} y1={PAD.t} y2={H - PAD.b} />
            <circle cx={x(idx)} cy={y(data[idx])} r={5} />
          </g>
        )}
      </svg>
      {idx !== null && (
        <div className="dash-tip" style={{ left: `${(x(idx) / W) * 100}%`, top: `${(y(data[idx]) / H) * 100}%` }} aria-live="polite">
          <small>{labels[idx]}</small><b>{fmt(data[idx])} plays</b>
        </div>
      )}
    </div>
  );
}

/* ---------- Donut: network health ---------- */
function Donut({ active }: { active: boolean }) {
  const total = NETWORK_HEALTH.reduce((a, b) => a + b.value, 0);
  const R = 42;
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="dash-donut">
      <svg viewBox="0 0 120 120" role="img" aria-label={NETWORK_HEALTH.map((s) => `${s.name} ${s.value}`).join(', ')}>
        <circle cx="60" cy="60" r={R} className="dash-donut-track" />
        {NETWORK_HEALTH.map((s, i) => {
          const len = (s.value / total) * C;
          const el = (
            <circle
              key={s.name}
              cx="60" cy="60" r={R}
              stroke={s.color}
              strokeDasharray={`${active ? Math.max(0, len - 2) : 0} ${C}`}
              strokeDashoffset={-acc}
              style={{ transitionDelay: `${i * 220}ms` }}
            />
          );
          acc += len;
          return el;
        })}
        <text x="60" y="58" textAnchor="middle" className="dash-donut-n">{Math.round((NETWORK_HEALTH[0].value / total) * 100)}%</text>
        <text x="60" y="74" textAnchor="middle" className="dash-donut-l">online</text>
      </svg>
      <ul>
        {NETWORK_HEALTH.map((s) => (
          <li key={s.name}><i style={{ background: s.color }} aria-hidden />{s.name}<b>{s.value}</b></li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Live feed ---------- */
interface FeedRow { id: number; time: string; screen: string; ad: string }
let feedId = 0;
const clock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const makeRow = (d = new Date()): FeedRow => ({
  id: ++feedId,
  time: clock(d),
  screen: FEED_SCREENS[Math.floor(Math.random() * FEED_SCREENS.length)],
  ad: FEED_ADS[Math.floor(Math.random() * FEED_ADS.length)],
});

function LiveFeed({ active }: { active: boolean }) {
  const [rows, setRows] = useState<FeedRow[]>(() => {
    const now = Date.now();
    return Array.from({ length: 6 }, (_, i) => makeRow(new Date(now - i * 7000)));
  });
  useInterval(() => setRows((r) => [makeRow(), ...r].slice(0, 6)), 2600, active);
  return (
    <div className="dash-feed">
      <div className="dash-panel-head"><span><span className="lp-live-dot" aria-hidden /> Live feed</span><small>last 6 plays</small></div>
      <ol aria-label="Latest plays (example data)">
        {rows.map((r, i) => (
          <li key={r.id} className={i === 0 && active && !prefersReducedMotion() ? 'is-new' : ''} style={{ opacity: 1 - i * 0.11 }}>
            <time>{r.time}</time><span>{r.screen}</span><code>{r.ad}</code>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Live dashboard section: framed browser window that straightens on scroll, realistic portal UI. */
export default function LiveDashboard() {
  const [range, setRange] = useState<Range>('7D');
  const [ref, seen] = useInView<HTMLDivElement>(0.2);
  const frameRef = useRef<HTMLDivElement>(null);
  const d = DASH_DATA[range];
  const total = useMemo(() => d.plays.reduce((a, b) => a + b, 0), [d]);
  const factor = { '7D': 1, '14D': 1.9, '30D': 4.2 }[range];
  const maxScreen = PLAYS_BY_SCREEN[0].value * 1.05;

  // Perspective tilt → flat as the window scrolls into view (CSS var, no re-render).
  useEffect(() => {
    const el = frameRef.current;
    if (!el || prefersReducedMotion()) return;
    let raf = 0;
    const update = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.75)));
      el.style.setProperty('--tilt', (1 - p).toFixed(3));
    };
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  const downloadCsv = () => {
    const rows = [['date', 'plays'], ...d.labels.map((l, i) => [l, String(d.plays[i])])];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `elb-proof-of-play-example-${range.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="dash-wrap" ref={ref}>
      <div className="dash-frame" ref={frameRef}>
        <div className="dash-bar" aria-hidden>
          <span className="dash-lights"><i /><i /><i /></span>
          <span className="dash-url"><span className="dash-lock" />portal.elb.app/proof-of-play</span>
          <span className="dash-bar-end" />
        </div>
        <div className="dash-body">
          <div className="dash-head">
            <div className="dash-title">
              <small className="lp-mono">Campaign · ELB-CAFE-014</small>
              <strong>Summer menu</strong>
            </div>
            <div className="dash-actions">
              <div className="lp-seg" role="group" aria-label="Date range">
                {RANGES.map((r) => (
                  <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
                ))}
              </div>
              <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={downloadCsv}>
                <Download size={15} aria-hidden /> Download CSV
              </button>
            </div>
          </div>

          <div className="dash-kpis">
            <Kpi label="Total plays" value={total} delta={d.delta} spark={d.plays.slice(-10)} active={seen} icon={Radio} />
            <Kpi label="Screens" value={d.screens} spark={[3, 3, 4, 4, 4, 5, d.screens]} active={seen} icon={Monitor} />
            <Kpi label="Avg per day" value={total / d.plays.length} delta={Math.round(d.delta / 2)} spark={d.plays.slice(-7)} active={seen} icon={TrendingUp} />
            <div className="dash-kpi is-status">
              <span className="dash-kpi-top"><span>Status</span><Activity size={14} aria-hidden /></span>
              <strong className="dash-live"><span className="lp-live-dot" aria-hidden /> Live</strong>
              <span className="dash-kpi-foot"><small className="lp-mono">Since 1 Dec · 09:00</small></span>
            </div>
          </div>

          <div className="dash-grid-main">
            <div className="dash-panel dash-panel-chart">
              <div className="dash-panel-head"><span>Plays per day</span><small>{d.labels[0]} – {d.labels[d.labels.length - 1]}</small></div>
              <AreaChart key={range} labels={d.labels} data={d.plays} active={seen} />
            </div>
            <div className="dash-side">
              <div className="dash-panel">
                <div className="dash-panel-head"><span>Plays by screen</span><small>{range}</small></div>
                <ul className={`dash-hbars ${seen ? 'is-in' : ''}`}>
                  {PLAYS_BY_SCREEN.map((s, i) => (
                    <li key={s.name}>
                      <span className="dash-hbar-label"><span>{s.name}</span><b>{fmt(s.value * factor)}</b></span>
                      <span className="dash-hbar"><span style={{ transform: `scaleX(${seen ? s.value / maxScreen : 0})`, transitionDelay: `${i * 120}ms` }} /></span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="dash-panel">
                <div className="dash-panel-head"><span>Network health</span><small>46 screens</small></div>
                <Donut active={seen} />
              </div>
            </div>
          </div>

          <LiveFeed active={seen} />
        </div>
      </div>

      <ul className="dash-callouts lp-stagger lp-reveal">
        <li><span className="dash-callout-ico" aria-hidden><Filter size={16} /></span><b>Filter by day, screen or ad</b><span>Slice every report the way your business thinks.</span></li>
        <li><span className="dash-callout-ico" aria-hidden><Download size={16} /></span><b>Export anytime</b><span>CSV in one click, for your records or your accountant.</span></li>
        <li><span className="dash-callout-ico" aria-hidden><Clock size={16} /></span><b>Every play timestamped</b><span>Logged by the screen itself, to the second.</span></li>
      </ul>
      <p className="dash-note lp-mono"><CalendarDays size={13} aria-hidden /> Example data · your portal shows your real plays</p>
    </div>
  );
}
