import { Link } from 'react-router-dom';
import { API_URL, api } from '../api';
import { useAsync } from '../hooks';
import { Card, Empty, ErrorBox, Loading, PageHeader, Stat } from '../components/common';
import { DeviceStatusBadge } from '../components/StatusBadge';
import { timeAgo } from '../utils';

export function OverviewPage() {
  const summary = useAsync(() => api.summary(), [], 15000);
  const offline = useAsync(() => api.devices({ status: 'offline' }), [], 15000);
  const pending = useAsync(() => api.devices({ status: 'pending' }), [], 15000);
  const s = summary.data;

  return (
    <>
      <PageHeader title="Overview" subtitle="Network health at a glance. Refreshes every 15 seconds." />
      <ErrorBox error={summary.error} onRetry={summary.reload} />
      {!s && summary.loading ? (
        <Loading />
      ) : s ? (
        <div className="stats-grid">
          <Stat label="Screens" value={s.devices.total} />
          <Stat label="Online" value={s.devices.online} tone="ok" />
          <Stat label="Offline" value={s.devices.offline} tone={s.devices.offline ? 'bad' : undefined} />
          <Stat label="Waiting to pair" value={s.devices.pending} tone={s.devices.pending ? 'warn' : undefined} />
          <Stat label="Plays today (UTC)" value={s.playsToday.toLocaleString()} />
          <Stat label="Ads ready" value={s.adsReady} />
        </div>
      ) : null}

      <TabletCard />

      <Card title="Offline screens">
        <ErrorBox error={offline.error} onRetry={offline.reload} />
        {offline.data && !offline.data.items.length && <Empty>All screens are online. 🎉</Empty>}
        <ul className="list">
          {offline.data?.items.map((d) => (
            <li key={d.id}>
              <Link to={`/screens/${d.id}`} className="list-row">
                <div className="grow">
                  <div className="strong">{d.name}</div>
                  <div className="muted small">{d.venueName ?? 'No venue'} · last seen {timeAgo(d.lastSeenAt)}</div>
                </div>
                <DeviceStatusBadge device={d} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {!!pending.data?.items.length && (
        <Card title="Waiting to pair" actions={<Link className="btn btn-sm" to="/screens">Pair a screen</Link>}>
          <ul className="list">
            {pending.data.items.map((d) => (
              <li key={d.id} className="list-row">
                <div className="grow">
                  <div className="strong">{d.name || `Device #${d.id}`}</div>
                  <div className="muted small">{d.model ?? 'Unknown model'} · registered {timeAgo(d.createdAt)}</div>
                </div>
                <DeviceStatusBadge device={d} />
              </li>
            ))}
          </ul>
        </Card>
      )}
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
    <Card title="Test on any tablet or browser">
      <ol className="steps">
        <li>
          On the tablet (same Wi-Fi), open <a className="code-inline" href={url} target="_blank" rel="noreferrer">{url}</a>
          {isLocal && <span className="muted small"> — replace <strong>localhost</strong> with this computer's LAN IP (e.g. 192.168.1.21)</span>}
        </li>
        <li>Tap <strong>Start</strong> — a 6-character pairing code appears.</li>
        <li>Here, go to <Link to="/screens">Screens</Link> → <strong>Pair screen</strong> and enter the code.</li>
        <li>Live ads targeting that screen start playing within ~30 seconds.</li>
      </ol>
      <p className="muted small">The web player is for testing and demos. Locked-down venue screens use the Android app.</p>
    </Card>
  );
}
