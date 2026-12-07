import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity, ArrowRight, Check, CheckCircle2, Clock, ExternalLink, Film, Link2,
  Monitor, Play, PlayCircle, Plus, Sparkles, UserPlus, WifiOff, X, type LucideIcon,
} from 'lucide-react';
import { API_URL, api } from '../api';
import { useAuth } from '../auth';
import { useAsync } from '../hooks';
import { Button } from '../components/Button';
import { Card, Empty, ErrorBox, PageHeader, Sparkline, Stat, chartAxis } from '../components/common';
import { DeviceStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { daysAgo, isoDate, timeAgo } from '../utils';

type TrendRange = 7 | 14 | 30;
const TREND_RANGES: TrendRange[] = [7, 14, 30];
const ACTIVITY_LIMIT = 6;

interface ActivityItem {
  key: string;
  at: string;
  label: string;
  detail: string;
  to: string;
  icon: LucideIcon;
  tone?: 'ok' | 'warn' | 'info';
}

async function loadActivity(): Promise<ActivityItem[]> {
  const [devices, ads, signups, leads] = await Promise.allSettled([
    api.devices({ status: 'pending' }),
    api.ads({ review: 'pending' }),
    api.signups('pending'),
    api.submissions(),
  ]);
  const out: ActivityItem[] = [];
  if (devices.status === 'fulfilled')
    for (const d of devices.value.items)
      out.push({ key: `d${d.id}`, at: d.createdAt, label: 'Screen registered', detail: d.name || `Device #${d.id}`, to: '/screens', icon: Monitor, tone: 'warn' });
  if (ads.status === 'fulfilled')
    for (const a of ads.value.items)
      out.push({ key: `a${a.id}`, at: a.createdAt, label: 'Ad awaiting review', detail: a.title, to: '/approvals', icon: Film });
  if (signups.status === 'fulfilled')
    for (const s of signups.value.items)
      out.push({ key: `s${s.id}`, at: s.createdAt, label: 'Advertiser signed up', detail: s.companyName, to: '/approvals', icon: UserPlus, tone: 'ok' });
  if (leads.status === 'fulfilled')
    for (const l of leads.value.items)
      out.push({ key: `l${l.id}`, at: l.createdAt, label: 'Lead received', detail: l.companyName || l.contactName, to: '/leads', icon: Sparkles, tone: 'info' });
  if (out.length === 0 && [devices, ads, signups, leads].every((r) => r.status === 'rejected'))
    throw (devices as PromiseRejectedResult).reason;
  return out.sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, ACTIVITY_LIMIT);
}

/** SVG Donut Ring for Network health; renders neutral grey ring when no screens are paired. */
function NetworkDonut({ online, offline, pending }: { online: number; offline: number; pending: number }) {
  const paired = online + offline;
  const total = paired + pending;
  const pct = paired ? Math.round((online / paired) * 100) : 0;
  const R = 44;
  const C = 2 * Math.PI * R;

  if (paired === 0) {
    return (
      <div className="overview-donut">
        <svg viewBox="0 0 120 120" role="img" aria-label="No paired screens">
          <circle cx="60" cy="60" r={R} className="donut-ring-empty" />
          <text x="60" y="53" textAnchor="middle" className="donut-num">0</text>
          <text x="60" y="67" textAnchor="middle" className="donut-sub">
            <tspan x="60">No paired</tspan>
            <tspan x="60" dy="10">screens</tspan>
          </text>
        </svg>
        <ul className="donut-legend">
          <li><span className="swatch hb-ok" /><span>Online</span><b>{online}</b></li>
          <li><span className="swatch hb-bad" /><span>Offline</span><b>{offline}</b></li>
          <li><span className="swatch hb-warn" /><span>Pairing</span><b>{pending}</b></li>
        </ul>
      </div>
    );
  }

  const segs = [
    { name: 'Online', value: online, color: 'var(--emerald-500)' },
    { name: 'Offline', value: offline, color: 'var(--rose-600)' },
    { name: 'Pairing', value: pending, color: 'var(--amber-500)' },
  ];
  let offset = 0;

  return (
    <div className="overview-donut">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${online} online, ${offline} offline, ${pending} pairing`}>
        <circle cx="60" cy="60" r={R} className="donut-ring-track" />
        {segs.map((seg) => {
          const len = total ? (seg.value / total) * C : 0;
          const el = seg.value > 0 ? (
            <circle
              key={seg.name}
              cx="60"
              cy="60"
              r={R}
              stroke={seg.color}
              strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
              strokeDashoffset={-offset}
              className="donut-seg"
            />
          ) : null;
          offset += len;
          return el;
        })}
        <text x="60" y="57" textAnchor="middle" className="donut-num">{pct}%</text>
        <text x="60" y="74" textAnchor="middle" className="donut-sub">online</text>
      </svg>
      <ul className="donut-legend">
        <li><span className="swatch hb-ok" /><span>Online</span><b>{online}</b></li>
        <li><span className="swatch hb-bad" /><span>Offline</span><b>{offline}</b></li>
        <li><span className="swatch hb-warn" /><span>Pairing</span><b>{pending}</b></li>
      </ul>
    </div>
  );
}

export function OverviewPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const [range, setRange] = useState<TrendRange>(14);
  const [busyAdId, setBusyAdId] = useState<number | null>(null);

  const summary = useAsync(() => api.summary(), [], 15000);
  const offline = useAsync(() => api.devices({ status: 'offline' }), [], 15000);
  const pending = useAsync(() => api.devices({ status: 'pending' }), [], 15000);
  const pendingAds = useAsync(() => api.ads({ review: 'pending' }), [], 30000);
  const activity = useAsync(loadActivity, [], 60000);

  const from = useMemo(() => daysAgo(range - 1), [range]);
  const to = useMemo(() => isoDate(new Date()), []);
  const trend = useAsync(() => api.report({ from, to, groupBy: 'day' }), [from, to], 60000);
  const byScreen = useAsync(() => api.report({ from, to, groupBy: 'device' }), [from, to], 60000);
  const s = summary.data;

  const series = useMemo(() => {
    const counts = new Map((trend.data?.rows ?? []).map((r) => [String(r.key).slice(0, 10), r.plays]));
    const out: { date: string; label: string; plays: number }[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    for (let i = 0; i < range; i++) {
      const k = isoDate(d);
      out.push({
        date: k,
        label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
        plays: counts.get(k) ?? 0,
      });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }, [trend.data, from, range]);

  const trendTotal = trend.data?.totals.plays ?? 0;
  const yTicks = useMemo(() => {
    const max = Math.max(...series.map((p) => p.plays), 0);
    const raw = Math.max(max, 10) / 5;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw)!;
    return Array.from({ length: 6 }, (_, i) => i * step);
  }, [series]);

  const paired = s ? s.devices.online + s.devices.offline : 0;
  const onlinePct = paired ? Math.round((s!.devices.online / paired) * 100) : 0;
  const screenRows = (byScreen.data?.rows ?? []).slice(0, 5);
  const maxScreenPlays = Math.max(...screenRows.map((r) => r.plays), 1);
  const queueAds = (pendingAds.data?.items ?? []).slice(0, 4);
  const lastRefresh = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const quickApprove = async (id: number, label: string) => {
    setBusyAdId(id);
    try {
      await api.approveAd(id);
      toast(`Approved ${label}`);
      await Promise.all([pendingAds.reload(), activity.reload(), summary.reload()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not approve', 'error');
    } finally {
      setBusyAdId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="NETWORK ADMIN"
        meta={<span className="refresh-chip mono">LAST REFRESH {lastRefresh}</span>}
        title={<>Network <em>overview</em></>}
        subtitle="Live fleet status, plays performance and review queue."
        actions={
          <>
            <Button variant="secondary" to="/reports"><PlayCircle size={16} aria-hidden /> Proof of play</Button>
            {canEdit && (
              <Button variant="primary" to="/screens?pair=1">
                <Plus size={16} aria-hidden /> Pair a screen
              </Button>
            )}
          </>
        }
      />
      <ErrorBox error={summary.error} onRetry={summary.reload} />

      {/* 6 KPI cards in one row on >=1280px */}
      {!s && summary.loading ? (
        <div className="stats-grid stats-grid-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="stat"><div className="skeleton" style={{ height: 96 }} aria-hidden /></div>
          ))}
        </div>
      ) : s ? (
        <div className="stats-grid stats-grid-6">
          <Stat label="Screens" value={s.devices.total} icon={Monitor} hint={`${paired} paired`} to="/screens" />
          <Stat label="Online" value={s.devices.online} tone="ok" icon={CheckCircle2} hint={paired ? `${onlinePct}% online` : 'None paired yet'} />
          <Stat
            label="Offline"
            value={s.devices.offline}
            tone={s.devices.offline ? 'bad' : undefined}
            icon={WifiOff}
            hint={s.devices.offline ? 'Needs attention' : 'All good'}
          />
          <Stat
            label="Pending pair"
            value={s.devices.pending}
            tone={s.devices.pending ? 'warn' : undefined}
            icon={Link2}
            hint={s.devices.pending ? `${s.devices.pending} need a code` : 'None waiting'}
            to="/screens"
          />
          <Stat label="Plays today" value={s.playsToday} icon={Play} hint="Since 00:00 UTC">
            <Sparkline values={series.map((p) => p.plays)} label={`Plays over the last ${range} days`} />
          </Stat>
          <Stat label="Ads ready" value={s.adsReady} icon={Film} to="/advertisers" hint="Playable" />
        </div>
      ) : null}

      {/* Row 2: Plays area chart (span 8) + Network health donut (span 4) */}
      <div className="grid-12">
        <Card
          className="col-span-8"
          title={<>Plays <em>trend</em></>}
          icon={PlayCircle}
          subtitle={`${trendTotal.toLocaleString()} plays logged · last ${range} days`}
          actions={
            <div className="overview-chart-head-actions">
              <div className="segmented segmented-tight" role="group" aria-label="Date range">
                {TREND_RANGES.map((r) => (
                  <button key={r} type="button" className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
                    {r}D
                  </button>
                ))}
              </div>
              <Link className="link-arrow" to="/reports">Report <ExternalLink size={14} aria-hidden /></Link>
            </div>
          }
        >
          <ErrorBox error={trend.error} onRetry={trend.reload} />
          {!trend.data && trend.loading ? (
            <div className="skeleton" style={{ height: 230 }} aria-hidden />
          ) : (
            <div className="chart chart-trend" role="img" aria-label={`Daily plays for the last ${range} days, ${trendTotal} in total`}>
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={series} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="playsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--violet-500)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="var(--violet-500)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" {...chartAxis} interval="preserveStartEnd" minTickGap={8} tickMargin={8} />
                  <YAxis {...chartAxis} width={44} allowDecimals={false} domain={[0, yTicks[yTicks.length - 1]]} ticks={yTicks} />
                  <Tooltip
                    cursor={{ stroke: 'var(--violet-300)', strokeDasharray: '4 4' }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="chart-tooltip">
                          <strong>{Number(payload[0].value).toLocaleString()} plays</strong>
                          {payload[0].payload.label}
                        </div>
                      ) : null
                    }
                  />
                  <Area type="monotone" dataKey="plays" stroke="var(--violet-600)" strokeWidth={2.4} fill="url(#playsFill)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="col-span-4" title={<>Network <em>health</em></>} icon={Activity} subtitle="Paired screens status">
          {s ? (
            <NetworkDonut online={s.devices.online} offline={s.devices.offline} pending={s.devices.pending} />
          ) : (
            <div className="skeleton" style={{ height: 180 }} aria-hidden />
          )}
        </Card>
      </div>

      {/* Row 3: Plays by screen + Approvals queue + Live activity feed */}
      <div className="grid-12">
        <Card className="col-span-4" title="Plays by screen" dense subtitle={`Top screens · ${range}D`}>
          {byScreen.loading && !byScreen.data ? (
            <div className="skeleton" style={{ height: 180 }} aria-hidden />
          ) : !screenRows.length ? (
            <Empty icon={Monitor} title="No plays recorded">Plays by screen appear once ads run.</Empty>
          ) : (
            <ul className="hbars-list">
              {screenRows.map((row) => (
                <li key={row.key}>
                  <div className="hbar-head">
                    <span className="ellipsis">{row.label}</span>
                    <b className="mono">{row.plays.toLocaleString()}</b>
                  </div>
                  <div className="bar-inline">
                    <div style={{ width: `${Math.max(4, Math.round((row.plays / maxScreenPlays) * 100))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          className="col-span-4"
          title="Approvals queue"
          dense
          subtitle="Client uploads awaiting review"
          actions={<Link className="link-arrow" to="/approvals">Queue <ArrowRight size={14} aria-hidden /></Link>}
        >
          {pendingAds.loading && !pendingAds.data ? (
            <div className="skeleton" style={{ height: 180 }} aria-hidden />
          ) : !queueAds.length ? (
            <Empty icon={CheckCircle2} title="Queue is clear">No client ads waiting for approval.</Empty>
          ) : (
            <ul className="ov-queue">
              {queueAds.map((ad) => (
                <li key={ad.id} className="ov-queue-item">
                  <div className="ov-queue-thumb">
                    {ad.url ? (
                      ad.type === 'video' ? <video src={`${ad.url}#t=0.5`} muted preload="metadata" playsInline /> : <img src={ad.url} alt="" />
                    ) : <Film size={14} aria-hidden />}
                  </div>
                  <div className="min0 grow">
                    <div className="strong ellipsis">{ad.title}</div>
                    <div className="muted small ellipsis">
                      {ad.advertiserName ?? 'Advertiser'} {ad.refCode && <span className="ref-code">{ad.refCode}</span>}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="ov-queue-btns">
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyAdId === ad.id}
                        onClick={() => quickApprove(ad.id, ad.refCode ?? ad.title)}
                        aria-label={`Approve ${ad.title}`}
                        title="Approve"
                      >
                        <Check size={14} aria-hidden />
                      </Button>
                      <Button size="sm" variant="ghost" to="/approvals" aria-label={`Review or reject ${ad.title}`} title="Review">
                        <X size={14} aria-hidden />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          className="col-span-4"
          title={<span className="inline-icon"><span className="live-dot" aria-hidden /> Live activity</span>}
          dense
          subtitle="Latest network events"
          actions={<Link className="link-arrow" to="/approvals">View all <ArrowRight size={14} aria-hidden /></Link>}
        >
          <ErrorBox error={activity.error} onRetry={activity.reload} />
          {!activity.data && activity.loading ? (
            <div className="skeleton" style={{ height: 180 }} aria-hidden />
          ) : (
            <div className="activity-wrap">
              <table className="activity-table">
                <thead>
                  <tr><th scope="col">Time</th><th scope="col">Event</th></tr>
                </thead>
                <tbody>
                  {activity.data?.length ? (
                    activity.data.slice(0, 6).map((a) => (
                      <tr key={a.key} className="activity-row-in">
                        <td className="t-time mono"><time dateTime={a.at} title={new Date(a.at).toLocaleString()}>{timeAgo(a.at)}</time></td>
                        <td className="t-event">
                          <Link to={a.to} className="activity-event">
                            <span className={`activity-ico ${a.tone ?? ''}`} aria-hidden><a.icon size={14} /></span>
                            <span className="min0 ellipsis">{a.label}: <span className="muted">{a.detail}</span></span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="activity-empty"><td colSpan={2}>No recent activity</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Offline / Pending / Test row */}
      <div className="grid-2">
        <Card title="Offline screens" dense subtitle="No heartbeat for 5+ minutes" actions={<Button size="sm" variant="ghost" to="/screens">All screens</Button>}>
          <ErrorBox error={offline.error} onRetry={offline.reload} />
          {offline.data && !offline.data.items.length && <Empty icon={CheckCircle2}>All screens are online.</Empty>}
          <ul className="list">
            {offline.data?.items.map((d) => (
              <li key={d.id}>
                <Link to={`/screens/${d.id}`} className="list-row">
                  <span className="list-icon bad" aria-hidden><WifiOff size={17} /></span>
                  <div className="grow min0">
                    <div className="strong ellipsis">{d.name}</div>
                    <div className="muted small">{d.venueName ?? 'No venue'} · last seen {timeAgo(d.lastSeenAt)}</div>
                  </div>
                  <DeviceStatusBadge device={d} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {pending.data?.items.length ? (
          <Card title="Waiting to pair" dense subtitle="Registered, not yet paired" actions={<Button size="sm" variant="primary" to="/screens?pair=1">Pair a screen</Button>}>
            <ul className="list">
              {pending.data.items.map((d) => (
                <li key={d.id} className="list-row">
                  <span className="list-icon warn" aria-hidden><Clock size={17} /></span>
                  <div className="grow min0">
                    <div className="strong ellipsis">{d.name || `Device #${d.id}`}</div>
                    <div className="muted small">{d.model ?? 'Unknown model'} · registered {timeAgo(d.createdAt)}</div>
                  </div>
                  <DeviceStatusBadge device={d} />
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <TabletCard />
        )}
      </div>
      {!!pending.data?.items.length && <TabletCard />}
    </>
  );
}

function playerUrl(): string {
  const origin = new URL(API_URL, window.location.href).origin;
  return `${origin}/player`;
}

function TabletCard() {
  const url = playerUrl();
  const isLocal = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  return (
    <Card title="Test on any tablet or browser" dense subtitle="The web player is for testing and demos. Venue screens use the Android app.">
      <ol className="steps">
        <li>
          On the tablet (same Wi-Fi), open <a className="code-inline" href={url} target="_blank" rel="noreferrer">{url}</a>
          {isLocal && <span className="muted small"> — replace <strong>localhost</strong> with this computer's LAN IP (e.g. 192.168.1.21)</span>}
        </li>
        <li>Tap <strong>Start</strong> — a 6-character pairing code appears.</li>
        <li>Here, go to <Link to="/screens">Screens</Link> → <strong>Pair screen</strong> and enter the code.</li>
        <li>Live ads targeting that screen start playing within ~30 seconds.</li>
      </ol>
    </Card>
  );
}
