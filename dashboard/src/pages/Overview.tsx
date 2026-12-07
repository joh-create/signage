import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity, ArrowRight, BarChart3, CheckCircle2, Clock, ExternalLink, Film, History, Link2, Monitor, Play, PlayCircle, Sparkles, UserPlus, WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { API_URL, api } from '../api';
import { useAsync } from '../hooks';
import { Card, Empty, ErrorBox, Loading, PageHeader, Sparkline, Stat, chartAxis } from '../components/common';
import { DeviceStatusBadge } from '../components/StatusBadge';
import { daysAgo, isoDate, timeAgo } from '../utils';

const TREND_DAYS = 14;
const ACTIVITY_LIMIT = 6;

interface ActivityItem { key: string; at: string; label: string; detail: string; to: string; icon: LucideIcon; tone?: 'ok' | 'warn' | 'info' }

/**
 * Recent activity, built only from existing read endpoints (there is no audit-log API): screens that
 * registered, ads awaiting review, advertiser sign-ups and leads. Each source is optional, so one
 * failing request never blanks the card.
 */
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
  if (out.length === 0 && [devices, ads, signups, leads].every((r) => r.status === 'rejected')) throw (devices as PromiseRejectedResult).reason;
  return out.sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, ACTIVITY_LIMIT);
}

export function OverviewPage() {
  const summary = useAsync(() => api.summary(), [], 15000);
  const offline = useAsync(() => api.devices({ status: 'offline' }), [], 15000);
  const pending = useAsync(() => api.devices({ status: 'pending' }), [], 15000);
  const activity = useAsync(loadActivity, [], 60000);
  const from = daysAgo(TREND_DAYS - 1);
  const to = isoDate(new Date());
  const trend = useAsync(() => api.report({ from, to, groupBy: 'day' }), [from, to], 60000);
  const s = summary.data;

  // Continuous day series (missing days = 0), same approach as the Reports page.
  const series = useMemo(() => {
    const counts = new Map((trend.data?.rows ?? []).map((r) => [String(r.key).slice(0, 10), r.plays]));
    const out: { date: string; label: string; plays: number }[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    for (let i = 0; i < TREND_DAYS; i++) {
      const k = isoDate(d);
      out.push({ date: k, label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }), plays: counts.get(k) ?? 0 });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }, [trend.data, from]);
  const trendTotal = trend.data?.totals.plays ?? 0;
  const busiest = series.reduce((m, p) => (p.plays > m.plays ? p : m), series[0]);
  // Even y-axis: 5 steps of a "nice" size (1, 2, 5 × 10ⁿ); 0–10 when there is no data yet.
  const yTicks = useMemo(() => {
    const max = Math.max(...series.map((p) => p.plays), 0);
    const raw = Math.max(max, 10) / 5;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw)!;
    return Array.from({ length: 6 }, (_, i) => i * step);
  }, [series]);
  const paired = s ? s.devices.online + s.devices.offline : 0;
  const onlinePct = paired ? Math.round((s!.devices.online / paired) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Network health at a glance. Refreshes every 15 seconds."
        actions={<Link className="btn" to="/reports"><PlayCircle size={18} aria-hidden /> Proof of play</Link>}
      />
      <ErrorBox error={summary.error} onRetry={summary.reload} />
      {!s && summary.loading ? (
        <Loading />
      ) : s ? (
        <div className="stats-grid stats-grid-6">
          <Stat label="Screens" value={s.devices.total} icon={Monitor} hint={`${paired} paired`} to="/screens" />
          <Stat label="Online" value={s.devices.online} tone="ok" icon={CheckCircle2} hint={paired ? `${onlinePct}% of paired screens` : 'No paired screens yet'} />
          <Stat
            label="Offline"
            value={s.devices.offline}
            tone={s.devices.offline ? 'bad' : undefined}
            icon={WifiOff}
            hint={s.devices.offline ? 'Needs attention' : 'All good'}
          />
          <Stat label="Waiting to pair" value={s.devices.pending} tone={s.devices.pending ? 'warn' : undefined} icon={Link2} hint={s.devices.pending ? 'Enter their pairing codes' : 'None waiting'} to="/screens" />
          <Stat label="Plays today" value={s.playsToday.toLocaleString()} icon={Play} hint="Since 00:00 UTC">
            <Sparkline values={series.map((p) => p.plays)} label={`Plays over the last ${TREND_DAYS} days`} />
          </Stat>
          <Stat label="Ads ready" value={s.adsReady} icon={Film} to="/advertisers" hint="Cached and playable" />
        </div>
      ) : null}

      <div className="grid-main">
        <Card
          title="Plays"
          icon={PlayCircle}
          subtitle={`Last ${TREND_DAYS} days, all screens`}
          actions={<Link className="link-arrow" to="/reports">Open report <ExternalLink size={16} aria-hidden /></Link>}
        >
          <ErrorBox error={trend.error} onRetry={trend.reload} />
          <div className="chart-total">
            <strong>{trendTotal.toLocaleString()}</strong> <span>plays logged</span>
          </div>
          {!trend.data && trend.loading ? (
            <div className="skeleton" style={{ height: 140 }} aria-hidden />
          ) : trendTotal === 0 ? (
            <Empty icon={PlayCircle} title={`No plays in the last ${TREND_DAYS} days yet.`}>Plays appear here as screens report them.</Empty>
          ) : (
            <dl className="plays-summary">
              <div><dt>Daily average</dt><dd>{Math.round(trendTotal / TREND_DAYS).toLocaleString()}</dd></div>
              <div><dt>Busiest day</dt><dd>{busiest.label} · {busiest.plays.toLocaleString()}</dd></div>
            </dl>
          )}
        </Card>

        <Card title="Network health" icon={Activity} subtitle="Paired screens by connection status">
          {s ? (
            <div className="health">
              <div className="health-figure">
                <strong>{paired ? `${onlinePct}%` : '—'}</strong>
                <span className="muted">{paired ? 'online right now' : 'No paired screens yet'}</span>
              </div>
              <div className="health-bar" role="img" aria-label={`${s.devices.online} online, ${s.devices.offline} offline, ${s.devices.pending} waiting to pair`}>
                {s.devices.online > 0 && <span className="hb-ok" style={{ flexGrow: s.devices.online }} />}
                {s.devices.offline > 0 && <span className="hb-bad" style={{ flexGrow: s.devices.offline }} />}
                {s.devices.pending > 0 && <span className="hb-warn" style={{ flexGrow: s.devices.pending }} />}
              </div>
              <ul className="health-legend">
                <li><span className="k"><span className="swatch hb-ok" /> Online</span><span className="v">{s.devices.online}</span></li>
                <li><span className="k"><span className="swatch hb-bad" /> Offline</span><span className="v">{s.devices.offline}</span></li>
                <li><span className="k"><span className="swatch hb-warn" /> Pairing</span><span className="v">{s.devices.pending}</span></li>
              </ul>
            </div>
          ) : (
            <div className="skeleton" style={{ height: 160 }} aria-hidden />
          )}
        </Card>
      </div>

      <div className="grid-trend">
        <Card title="Plays trend" icon={BarChart3} subtitle={`Daily plays (last ${TREND_DAYS} days)`}>
          {!trend.data && trend.loading ? (
            <div className="skeleton" style={{ height: 240 }} aria-hidden />
          ) : (
            <div className="chart chart-trend" role="img" aria-label={`Daily plays for the last ${TREND_DAYS} days, ${trendTotal} in total`}>
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="playsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--violet-500)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--violet-500)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--slate-150)" vertical={false} />
                  <XAxis dataKey="label" {...chartAxis} fontSize={12} interval="preserveStartEnd" minTickGap={6} tickMargin={8} />
                  <YAxis {...chartAxis} fontSize={12} width={44} allowDecimals={false} domain={[0, yTicks[yTicks.length - 1]]} ticks={yTicks} />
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
                  <Area type="monotone" dataKey="plays" stroke="var(--violet-600)" strokeWidth={2.5} fill="url(#playsFill)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Recent activity"
          icon={History}
          subtitle="New screens, ads to review, sign-ups and leads"
          actions={<Link className="link-arrow" to="/approvals">View all <ArrowRight size={16} aria-hidden /></Link>}
        >
          <ErrorBox error={activity.error} onRetry={activity.reload} />
          {!activity.data && activity.loading ? (
            <div className="skeleton" style={{ height: 180 }} aria-hidden />
          ) : (
            <div className="activity-wrap">
              <table className="activity-table">
                <thead>
                  <tr><th scope="col">Time</th><th scope="col">Event</th><th scope="col">Details</th></tr>
                </thead>
                <tbody>
                  {activity.data?.length ? (
                    activity.data.map((a) => (
                      <tr key={a.key}>
                        <td className="t-time"><time dateTime={a.at} title={new Date(a.at).toLocaleString()}>{timeAgo(a.at)}</time></td>
                        <td className="t-event">
                          <Link to={a.to} className="activity-event">
                            <span className={`activity-ico ${a.tone ?? ''}`} aria-hidden><a.icon size={16} /></span>
                            {a.label}
                          </Link>
                        </td>
                        <td className="t-detail" title={a.detail}>{a.detail}</td>
                      </tr>
                    ))
                  ) : (
                    <tr className="activity-empty"><td colSpan={3}>No recent activity</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Offline screens" subtitle="No heartbeat for 5+ minutes" actions={<Link className="btn btn-sm btn-ghost" to="/screens">All screens</Link>}>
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
          <Card title="Waiting to pair" subtitle="Registered, not yet paired" actions={<Link className="btn btn-sm btn-primary" to="/screens">Pair a screen</Link>}>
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

/** Web player URL: same origin as the API (the backend serves /player). */
function playerUrl(): string {
  const origin = new URL(API_URL, window.location.href).origin;
  return `${origin}/player`;
}

function TabletCard() {
  const url = playerUrl();
  const isLocal = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  return (
    <Card title="Test on any tablet or browser" subtitle="The web player is for testing and demos. Venue screens use the Android app.">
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
