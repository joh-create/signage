import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Activity,
  CalendarDays,
  Clock,
  Download,
  Filter,
  Monitor,
  Pause,
  Play,
  Radio,
  TrendingUp,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  DASH_DATA,
  HOURLY_PLAYS,
  INDIA_ARCS,
  INDIA_CITIES,
  LIVE_FEED_POOL,
  NETWORK_HEALTH,
  PLAYS_BY_SCREEN,
  type FeedEventKind,
  type Range,
} from './data';
import {
  Sparkline,
  smoothPath,
  useInView,
  useInterval,
  usePrefersReducedMotion,
  useTween,
  useVisibilityActive,
} from './motion';

const RANGES: Range[] = ['7D', '14D', '30D'];
type FeedFilter = 'ALL' | 'PLAY' | 'APPROVED';
const FEED_FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'PLAY', label: 'Plays' },
  { id: 'APPROVED', label: 'Approvals' },
];

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

function Kpi({
  label,
  value,
  delta,
  spark,
  active,
  reduced,
  icon: Icon,
}: {
  label: string;
  value: number;
  delta?: number;
  spark: number[];
  active: boolean;
  reduced: boolean;
  icon: typeof Radio;
}) {
  const v = useTween(value, active, 1100);
  return (
    <div className="dash-kpi">
      <span className="dash-kpi-top">
        <span>{label}</span>
        <Icon size={14} aria-hidden />
      </span>
      <strong className="lp-num">{fmt(v)}</strong>
      <span className="dash-kpi-foot">
        {delta !== undefined && (
          <motion.span
            className="dash-delta"
            initial={reduced ? false : { scale: 0.72, opacity: 0 }}
            animate={active ? { scale: 1, opacity: 1 } : { scale: 0.72, opacity: 0 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 22, delay: 0.25 }}
          >
            +{delta}%
          </motion.span>
        )}
        <Sparkline data={spark} width={72} height={22} />
      </span>
    </div>
  );
}

/* ---------- Main area chart with avg line, peak badge, scan sweep, pulsing last point & crosshair ---------- */
const W = 640;
const H = 224;
const PAD = { l: 38, r: 16, t: 26, b: 26 };

function AreaChart({
  labels,
  data,
  active,
  reduced,
}: {
  labels: string[];
  data: number[];
  active: boolean;
  reduced: boolean;
}) {
  const [idx, setIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const max = Math.ceil((Math.max(...data) * 1.18) / 100) * 100;
  const avg = Math.round(data.reduce((a, b) => a + b, 0) / data.length);
  const x = (i: number) => PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const pts = data.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smoothPath(pts);
  const area = `${line} L${x(data.length - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`;
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  const every = Math.ceil(data.length / 7);
  const peak = data.indexOf(Math.max(...data));
  const lastIdx = data.length - 1;
  const peakX = Math.max(PAD.l + 44, Math.min(W - PAD.r - 44, x(peak)));
  const peakY = Math.max(18, y(data[peak]) - 14);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (data.length - 1));
    setIdx(Math.max(0, Math.min(data.length - 1, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setIdx((c) =>
        Math.max(
          0,
          Math.min(
            data.length - 1,
            (c ?? (e.key === 'ArrowRight' ? -1 : data.length)) + (e.key === 'ArrowRight' ? 1 : -1),
          ),
        ),
      );
    }
    if (e.key === 'Escape') setIdx(null);
  };

  return (
    <div className="dash-chart-wrap">
      <svg
        ref={svgRef}
        className={`dash-chart ${active ? 'is-in' : ''}`}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        tabIndex={0}
        aria-label={`Plays per day, ${labels[0]} to ${labels[labels.length - 1]}. Peak ${fmt(data[peak])} on ${labels[peak]}. Average ${fmt(avg)} plays. Use arrow keys to read each day.`}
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
          <linearGradient id="dash-scan-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0" />
            <stop offset="50%" stopColor="#e9ddff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <g key={t} className="dash-grid">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
            <text x={PAD.l - 8} y={y(t) + 3} textAnchor="end">
              {t >= 1000 ? `${t / 1000}k` : t}
            </text>
          </g>
        ))}

        {/* Dashed Average line + label */}
        <g className="dash-avg-line">
          <line x1={PAD.l} x2={W - PAD.r} y1={y(avg)} y2={y(avg)} strokeDasharray="4 4" />
          <rect x={W - PAD.r - 44} y={y(avg) - 10} width="44" height="14" rx="4" />
          <text x={W - PAD.r - 22} y={y(avg)} textAnchor="middle">
            AVG {avg}
          </text>
        </g>

        {labels.map(
          (l, i) =>
            (i % every === 0 || i === labels.length - 1) && (
              <text key={l} className="dash-xl" x={x(i)} y={H - 6} textAnchor="middle">
                {l}
              </text>
            ),
        )}

        <path className="dash-area" d={area} fill="url(#dash-fill)" />
        <path className="dash-line" d={line} stroke="url(#dash-stroke)" pathLength={1} />

        {/* Single moving scan highlight sweep on enter */}
        {active && !reduced && (
          <rect
            className="dash-scan-sweep"
            x={PAD.l}
            y={PAD.t}
            width="90"
            height={H - PAD.t - PAD.b}
            fill="url(#dash-scan-grad)"
            pointerEvents="none"
          />
        )}

        {/* Peak day badge */}
        <g className={`dash-peak-badge ${active ? 'is-in' : ''}`} transform={`translate(${peakX}, ${peakY})`}>
          <rect x="-42" y="-11" width="84" height="17" rx="8.5" />
          <text x="0" y="0.5" textAnchor="middle">
            PEAK · {labels[peak]}
          </text>
        </g>

        {/* Latest point pulsing marker */}
        <g className="dash-latest-pt" transform={`translate(${x(lastIdx)}, ${y(data[lastIdx])})`}>
          <circle className="dash-latest-ring" r="5" />
          <circle className="dash-latest-dot" r="4" />
        </g>

        {idx !== null && (
          <g className="dash-cross">
            <line x1={x(idx)} x2={x(idx)} y1={PAD.t} y2={H - PAD.b} />
            <circle cx={x(idx)} cy={y(data[idx])} r={5} />
          </g>
        )}
      </svg>
      {idx !== null && (
        <div
          className="dash-tip"
          style={{ left: `${(x(idx) / W) * 100}%`, top: `${(y(data[idx]) / H) * 100}%` }}
          aria-live="polite"
        >
          <small>{labels[idx]}</small>
          <b>{fmt(data[idx])} plays</b>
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
              cx="60"
              cy="60"
              r={R}
              stroke={s.color}
              strokeDasharray={`${active ? Math.max(0, len - 2) : 0} ${C}`}
              strokeDashoffset={-acc}
              style={{ transitionDelay: `${i * 220}ms` }}
            />
          );
          acc += len;
          return el;
        })}
        <text x="60" y="58" textAnchor="middle" className="dash-donut-n">
          {Math.round((NETWORK_HEALTH[0].value / total) * 100)}%
        </text>
        <text x="60" y="74" textAnchor="middle" className="dash-donut-l">
          online
        </text>
      </svg>
      <ul>
        {NETWORK_HEALTH.map((s) => (
          <li key={s.name}>
            <i style={{ background: s.color }} aria-hidden />
            {s.name}
            <b>{s.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Live feed (inside left column under Plays per day) ---------- */
interface FeedRow {
  id: number;
  time: string;
  screen: string;
  ad: string;
  kind: FeedEventKind;
  location: string;
}

let feedSeq = 0;
const formatClock = (d: Date) =>
  d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function makeFeedRow(d = new Date(), seedIdx?: number): FeedRow {
  const idx = seedIdx ?? Math.floor(Math.random() * LIVE_FEED_POOL.length);
  const tpl = LIVE_FEED_POOL[idx % LIVE_FEED_POOL.length];
  return {
    id: ++feedSeq,
    time: formatClock(d),
    screen: tpl.screen,
    ad: tpl.ad,
    kind: tpl.kind,
    location: tpl.location,
  };
}

function LiveFeed({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [filter, setFilter] = useState<FeedFilter>('ALL');
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 767px)');
    if (!mq) return;
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const [rows, setRows] = useState<FeedRow[]>(() => {
    const now = Date.now();
    return Array.from({ length: 12 }, (_, i) => makeFeedRow(new Date(now - i * 4200), i));
  });

  const feedRunning = active && !paused && !hovered && !reduced;

  useInterval(() => {
    setRows((prev) => [makeFeedRow(), ...prev].slice(0, 14));
  }, 2400, feedRunning);

  const visibleLimit = isMobile ? 4 : 6;
  const filtered = useMemo(() => {
    const list = filter === 'ALL' ? rows : rows.filter((r) => r.kind === filter);
    return list.slice(0, visibleLimit);
  }, [rows, filter, visibleLimit]);

  return (
    <div
      className="dash-panel dash-feed"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="dash-feed-head">
        <div className="dash-feed-title">
          <span className="lp-live-dot" aria-hidden />
          <span>Live feed</span>
          <span className={`dash-feed-badge lp-mono ${feedRunning ? '' : 'is-paused'}`}>
            {feedRunning ? 'UPDATING' : 'PAUSED'}
          </span>
        </div>

        <div className="dash-feed-tools">
          <div className="dash-feed-filter" role="group" aria-label="Filter live feed">
            {FEED_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="dash-feed-pause"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume live feed' : 'Pause live feed'}
            aria-pressed={paused}
            title={paused ? 'Resume feed' : 'Pause feed'}
          >
            {paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />}
          </button>
        </div>
      </div>

      <ol aria-label="Latest screen events (example data)">
        <AnimatePresence initial={false}>
          {filtered.map((r, i) => (
            <motion.li
              key={r.id}
              layout={!reduced}
              initial={reduced ? false : { opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1 - i * 0.08, height: 'auto', y: 0 }}
              exit={reduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
              className={i === 0 && feedRunning ? 'is-new' : ''}
            >
              <time>{r.time}</time>
              <span className="dash-feed-screen">{r.screen}</span>
              <code>{r.ad}</code>
              <span className={`dash-ev-chip is-${r.kind.toLowerCase()}`}>{r.kind}</span>
              <span className="dash-feed-loc">{r.location}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </div>
  );
}

/* ---------- New graphic card: Plays by hour (24-col violet intensity heatmap) ---------- */
function HourlyHeatmap({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const maxVal = Math.max(...HOURLY_PLAYS);

  return (
    <div className="dash-panel dash-heatmap-card">
      <div className="dash-panel-head">
        <span>Plays by hour</span>
        <small>
          {hoverHour !== null
            ? `${String(hoverHour).padStart(2, '0')}:00 · ${HOURLY_PLAYS[hoverHour]} plays`
            : 'Peak 19:00 · 492 plays'}
        </small>
      </div>
      <div className={`dash-heat-strip ${active ? 'is-in' : ''}`} role="list" aria-label="Plays by hour heatmap">
        {HOURLY_PLAYS.map((val, h) => {
          const ratio = val / maxVal;
          const alpha = 0.14 + ratio * 0.86;
          return (
            <button
              key={h}
              type="button"
              className={`dash-heat-col ${hoverHour === h ? 'is-hover' : ''}`}
              onMouseEnter={() => setHoverHour(h)}
              onMouseLeave={() => setHoverHour(null)}
              onFocus={() => setHoverHour(h)}
              onBlur={() => setHoverHour(null)}
              aria-label={`${String(h).padStart(2, '0')}:00 — ${val} plays`}
              style={{
                ['--heat-a' as string]: alpha.toFixed(2),
                ['--heat-h' as string]: `${Math.round(24 + ratio * 76)}%`,
                transitionDelay: reduced ? '0ms' : `${h * 22}ms`,
              }}
            >
              <span className="dash-heat-bar" />
              {h % 6 === 0 && <small>{String(h).padStart(2, '0')}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- New graphic card: India dot-grid map ("Screens online") ---------- */
const INDIA_DOTS: [number, number][] = [
  [98, 22], [108, 22],
  [92, 32], [102, 32], [112, 32],
  [84, 42], [94, 42], [104, 42], [114, 42],
  [74, 54], [84, 54], [94, 54], [104, 54], [114, 54], [124, 54],
  [66, 66], [76, 66], [86, 66], [96, 66], [106, 66], [116, 66], [128, 66], [140, 66],
  [58, 78], [68, 78], [78, 78], [88, 78], [98, 78], [108, 78], [118, 78], [130, 78], [144, 78], [156, 78],
  [54, 90], [64, 90], [74, 90], [84, 90], [94, 90], [104, 90], [114, 90], [126, 90], [138, 90], [150, 90], [164, 90],
  [58, 102], [68, 102], [78, 102], [88, 102], [98, 102], [108, 102], [118, 102], [130, 102], [142, 102],
  [62, 114], [72, 114], [82, 114], [92, 114], [102, 114], [112, 114], [124, 114], [134, 114],
  [66, 126], [76, 126], [86, 126], [96, 126], [106, 126], [116, 126], [128, 126],
  [72, 138], [82, 138], [92, 138], [102, 138], [112, 138], [122, 138], [132, 138],
  [78, 150], [88, 150], [98, 150], [108, 150], [118, 150], [128, 150],
  [84, 162], [94, 162], [104, 162], [114, 162], [124, 162],
  [90, 174], [100, 174], [110, 174], [120, 174],
  [98, 186], [108, 186], [116, 186],
  [104, 198], [110, 198],
];

function ScreensOnlineMap({ active, reduced }: { active: boolean; reduced: boolean }) {
  const cityById = useMemo(
    () => Object.fromEntries(INDIA_CITIES.map((c) => [c.id, c])),
    [],
  );

  return (
    <div className="dash-panel dash-india-card">
      <div className="dash-panel-head">
        <span>Screens online</span>
        <small>5 cities · 126 active</small>
      </div>
      <div className="dash-india-body">
        <svg className="dash-india-svg" viewBox="36 12 150 198" role="img" aria-label="India screens network map across Delhi, Mumbai, Hyderabad, Bengaluru and Chennai">
          {/* Decorative India dot-grid (< 25% opacity) */}
          <g fill="rgba(216, 196, 255, 0.22)">
            {INDIA_DOTS.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="1.45" />
            ))}
          </g>

          {/* Thin animated arcs between hub cities */}
          <g fill="none" stroke="rgba(167, 139, 250, 0.24)" strokeWidth="1">
            {INDIA_ARCS.map(([fromId, toId], i) => {
              const a = cityById[fromId];
              const b = cityById[toId];
              if (!a || !b) return null;
              const mx = (a.x + b.x) / 2 + (i % 2 === 0 ? -12 : 12);
              const my = (a.y + b.y) / 2 - 8;
              const pathD = `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`;
              return (
                <path
                  key={`${fromId}-${toId}`}
                  d={pathD}
                  className={active && !reduced ? 'dash-india-arc' : ''}
                  strokeDasharray="3 4"
                />
              );
            })}
          </g>

          {/* Pulsing city nodes */}
          {INDIA_CITIES.map((c, i) => (
            <g key={c.id} transform={`translate(${c.x}, ${c.y})`}>
              {!reduced && active && (
                <circle
                  className="dash-city-pulse"
                  r="6"
                  style={{ animationDelay: `${i * 0.45}s` }}
                />
              )}
              <circle className="dash-city-dot" r="3" />
              <text
                x={c.id === 'mumbai' ? -6 : 6}
                y="3"
                textAnchor={c.id === 'mumbai' ? 'end' : 'start'}
                className="dash-city-label"
              >
                {c.name}
              </text>
            </g>
          ))}
        </svg>

        <div className="dash-india-legend">
          <div>
            <span className="dash-legend-item">
              <i className="is-node" aria-hidden /> Active city hub
            </span>
            <span className="dash-legend-item">
              <i className="is-arc" aria-hidden /> Sync corridor
            </span>
          </div>
          <ul className="dash-city-list">
            {INDIA_CITIES.map((c) => (
              <li key={c.id}>
                <span>{c.name}</span>
                <b>{c.screens}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Live dashboard section: framed browser window that straightens on scroll, realistic portal UI. */
export default function LiveDashboard() {
  const [range, setRange] = useState<Range>('7D');
  const [ref, seen] = useInView<HTMLDivElement>(0.15);
  const frameRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const visibleActive = useVisibilityActive(frameRef);

  const d = DASH_DATA[range];
  const total = useMemo(() => d.plays.reduce((a, b) => a + b, 0), [d]);
  const factor = { '7D': 1, '14D': 1.9, '30D': 4.2 }[range];
  const maxScreen = PLAYS_BY_SCREEN[0].value * 1.05;

  // Perspective tilt -> flat as the window scrolls into view (CSS var, no re-render).
  useEffect(() => {
    const el = frameRef.current;
    if (!el || reduced) {
      el?.style.setProperty('--tilt', '0');
      return;
    }
    let raf = 0;
    const update = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.72)));
      el.style.setProperty('--tilt', (1 - p).toFixed(3));
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reduced]);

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
    <MotionConfig reducedMotion="user">
      <div className={`dash-wrap ${!visibleActive || reduced ? 'is-paused' : ''}`} ref={ref}>
        <div className="dash-frame" ref={frameRef}>
          <span className="dash-frame-border" aria-hidden="true" />
          <div className="dash-bar" aria-hidden>
            <span className="dash-lights">
              <i />
              <i />
              <i />
            </span>
            <span className="dash-url">
              <span className="dash-lock" />
              portal.elb.app/proof-of-play
            </span>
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
                    <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                      {r}
                    </button>
                  ))}
                </div>
                <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={downloadCsv}>
                  <Download size={15} aria-hidden /> Download CSV
                </button>
              </div>
            </div>

            <div className="dash-kpis">
              <Kpi
                label="Total plays"
                value={total}
                delta={d.delta}
                spark={d.plays.slice(-10)}
                active={seen}
                reduced={reduced}
                icon={Radio}
              />
              <Kpi
                label="Screens"
                value={d.screens}
                spark={[3, 3, 4, 4, 4, 5, d.screens]}
                active={seen}
                reduced={reduced}
                icon={Monitor}
              />
              <Kpi
                label="Avg per day"
                value={total / d.plays.length}
                delta={Math.round(d.delta / 2)}
                spark={d.plays.slice(-7)}
                active={seen}
                reduced={reduced}
                icon={TrendingUp}
              />
              <div className="dash-kpi is-status">
                <span className="dash-kpi-top">
                  <span>Status</span>
                  <Activity size={14} aria-hidden />
                </span>
                <div className="dash-live-row">
                  <strong className="dash-live">
                    <span className="lp-live-dot" aria-hidden /> Live
                  </strong>
                  <svg className="dash-ecg" viewBox="0 0 84 24" width="76" height="22" aria-hidden="true">
                    <path
                      className="dash-ecg-path"
                      d="M2 14 H18 L24 6 L30 20 L36 3 L42 17 L48 12 L54 14 H82"
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <span className="dash-kpi-foot">
                  <small className="lp-mono">Since 1 Dec · 09:00</small>
                </span>
              </div>
            </div>

            <div className="dash-grid-main">
              <div className="dash-col-main">
                <div className="dash-panel dash-panel-chart">
                  <div className="dash-panel-head">
                    <span>Plays per day</span>
                    <small>
                      {d.labels[0]} – {d.labels[d.labels.length - 1]}
                    </small>
                  </div>
                  <AreaChart key={range} labels={d.labels} data={d.plays} active={seen} reduced={reduced} />
                </div>
                <LiveFeed active={seen && visibleActive} reduced={reduced} />
              </div>

              <div className="dash-side">
                <div className="dash-panel">
                  <div className="dash-panel-head">
                    <span>Plays by screen</span>
                    <small>{range}</small>
                  </div>
                  <ul className={`dash-hbars ${seen ? 'is-in' : ''}`}>
                    {PLAYS_BY_SCREEN.map((s, i) => (
                      <li key={s.name}>
                        <span className="dash-hbar-label">
                          <span>{s.name}</span>
                          <b>{fmt(s.value * factor)}</b>
                        </span>
                        <span className="dash-hbar">
                          <span
                            style={{
                              transform: `scaleX(${seen ? s.value / maxScreen : 0})`,
                              transitionDelay: `${i * 120}ms`,
                            }}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="dash-panel">
                  <div className="dash-panel-head">
                    <span>Network health</span>
                    <small>46 screens</small>
                  </div>
                  <Donut active={seen} />
                </div>
              </div>
            </div>

            <div className="dash-grid-extra">
              <HourlyHeatmap active={seen} reduced={reduced} />
              <ScreensOnlineMap active={seen && visibleActive} reduced={reduced} />
            </div>
          </div>
        </div>

        <ul className="dash-callouts lp-stagger lp-reveal">
          <li>
            <span className="dash-callout-ico" aria-hidden>
              <Filter size={16} />
            </span>
            <b>Filter by day, screen or ad</b>
            <span>Slice every report the way your business thinks.</span>
          </li>
          <li>
            <span className="dash-callout-ico" aria-hidden>
              <Download size={16} />
            </span>
            <b>Export anytime</b>
            <span>CSV in one click, for your records or your accountant.</span>
          </li>
          <li>
            <span className="dash-callout-ico" aria-hidden>
              <Clock size={16} />
            </span>
            <b>Every play timestamped</b>
            <span>Logged by the screen itself, to the second.</span>
          </li>
        </ul>
        <p className="dash-note lp-mono">
          <CalendarDays size={13} aria-hidden /> Example data · your portal shows your real plays
        </p>
      </div>
    </MotionConfig>
  );
}
