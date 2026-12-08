import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Activity, HardDrive, ArrowLeft, Package, PlayCircle, Timer, Volume2, VolumeX, Wifi } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import { useLookups } from '../lookups';
import { buildLoop, isActive, nowParts } from '../rotation';
import type { Ad, CommandType, DeviceDetail } from '../types';
import { Button } from '../components/Button';
import { Card, ErrorBox, Field, Loading, PageHeader, Stat, ChartTooltip, chartAxis } from '../components/common';
import { Badge, CommandStatusBadge, DeviceStatusBadge } from '../components/StatusBadge';
import { ConfirmButton } from '../components/ConfirmButton';
import { Modal } from '../components/Modal';
import { IdSelect } from '../components/Selects';
import { Qr } from '../components/Qr';
import { useToast } from '../components/Toast';
import { formatDateRange, formatDateTime, formatDuration, formatMb, formatUptime, signalLabel, timeAgo, whenSummary } from '../utils';
import { COMMAND_LABELS } from './Screens';

export function ScreenDetailPage() {
  const id = Number(useParams().id);
  const { data, error, loading, reload } = useAsync(() => api.device(id), [id], 15000);

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorBox error={error ?? 'Screen not found'} onRetry={reload} />;
  return <ScreenDetail device={data} reload={reload} error={error} />;
}

function ScreenDetail({ device: d, reload, error }: { device: DeviceDetail; reload: () => Promise<void>; error: string | null }) {
  const { canEdit } = useAuth();
  const toast = useToast();

  const send = async (type: CommandType, payload?: Record<string, unknown>) => {
    await api.sendCommand(d.id, type, payload);
    toast(`${COMMAND_LABELS[type]} queued — the screen picks it up within ~30 s`);
    await reload();
  };

  const storagePct = d.totalStorageMb ? Math.round((d.freeStorageMb ?? 0) / d.totalStorageMb * 100) : null;

  return (
    <>
      <PageHeader
        title={d.name || `Device #${d.id}`}
        subtitle={<><Link to="/screens" className="back-link" style={{ display: 'inline-flex' }}><ArrowLeft size={14} aria-hidden /> Screens</Link> · {d.venueName ?? 'No venue'} · {d.groupName ?? 'No group'}</>}
        actions={<DeviceStatusBadge device={d} />}
      />
      <ErrorBox error={error} />
      {d.lastError && <div className="alert alert-warn"><strong>Last error:</strong> {d.lastError}</div>}

      <div className="stats-grid stats-grid-6">
        <Stat icon={Activity} label="Last seen" value={timeAgo(d.lastSeenAt)} tone={d.status === 'active' ? (d.online ? 'ok' : 'bad') : undefined} />
        <Stat icon={PlayCircle} label="Now playing" value={<span className="small">{d.currentAdTitle ?? '—'}</span>} />
        <Stat icon={Timer} label="Uptime" value={formatUptime(d.uptimeSec)} />
        <Stat
          icon={HardDrive}
          label={`Storage free${storagePct != null ? ` (${storagePct}%)` : ''}`}
          value={formatMb(d.freeStorageMb)}
          tone={storagePct != null && storagePct < 10 ? 'bad' : undefined}
        />
        <Stat icon={Wifi} label={`Wi-Fi ${d.wifiSsid ?? ''}`} value={<span className="small">{signalLabel(d.wifiRssi)}</span>} />
        <Stat icon={Package} label="App version" value={d.appVersion ?? '—'} />
      </div>

      <div className="grid-2 grid-2-stretch">
        <ScreenshotCard device={d} canEdit={canEdit} reload={reload} />
        <LoopCard device={d} reload={reload} />
      </div>

      <TvHealthCard device={d} />

      <HealthChart device={d} />

      <div className="grid-2">
        <Card title="Commands">
          {canEdit ? (
            <div className="button-grid">
              <Button variant="secondary" onClick={() => send('refresh_playlist').catch((e) => toast(errorMessage(e), 'error'))}>Refresh content</Button>
              {d.standby ? (
                <Button onClick={() => send('screen_on').catch((e) => toast(errorMessage(e), 'error'))}>Turn screen on</Button>
              ) : (
                <ConfirmButton title="Turn the screen off?" message="The TV goes black and stops playing ads (standby) until you turn it on again here. The TV itself stays powered and connected." confirmLabel="Turn off" onConfirm={() => send('screen_off')}>
                  Turn screen off
                </ConfirmButton>
              )}
              <Button variant="secondary" onClick={() => send('restart_app').catch((e) => toast(errorMessage(e), 'error'))}>Restart app</Button>
              {d.deviceOwner !== false && (
                <ConfirmButton title="Reboot device?" message="The screen will be blank for about a minute." danger confirmLabel="Reboot" onConfirm={() => send('reboot')}>
                  Reboot
                </ConfirmButton>
              )}
              <ConfirmButton title="Clear cache?" message="All media will be deleted and downloaded again. Playback may stop until downloads finish." danger confirmLabel="Clear cache" onConfirm={() => send('clear_cache')}>
                Clear cache
              </ConfirmButton>
              <UpdateAppButton onSend={(releaseId) => send('update_app', releaseId ? { releaseId } : undefined)} />
              <MoveServerButton onSend={(url) => send('set_server_url', { url })} />
            </div>
          ) : (
            <p className="muted">Read-only account.</p>
          )}
          {canEdit && d.standby && <p className="muted small">This screen is in standby: black, not playing ads.</p>}
          {canEdit && d.deviceOwner === false && (
            <p className="muted small">
              Remote reboot isn't available on this screen (the player isn't Android device owner). Use Restart app, or the TV's power.
            </p>
          )}
        </Card>
        {canEdit && <WifiCard device={d} reload={reload} />}
      </div>

      <div className="grid-2">
        <AccessCodeCard device={d} reload={reload} />
        <Card title="Device info">
          <dl className="kv">
            <dt>Device ID</dt><dd>{d.id}</dd>
            <dt>Model</dt><dd>{d.model ?? '—'}</dd>
            <dt>Android</dt><dd>{d.osVersion ?? '—'}</dd>
            <dt>Registered</dt><dd>{formatDateTime(d.createdAt)}</dd>
            <dt>Last seen</dt><dd>{formatDateTime(d.lastSeenAt)}</dd>
          </dl>
        </Card>
      </div>

      <div className="grid-2">
        {canEdit && <SettingsCard device={d} reload={reload} />}
        {d.status !== 'pending' && <AdvertiseCard device={d} canEdit={canEdit} reload={reload} />}
      </div>

      <Card title="Command history">
        <div className="table-wrap">
          <table className="table table-compact">
            <thead><tr><th>Command</th><th>Status</th><th>Created</th><th>Result</th></tr></thead>
            <tbody>
              {d.commands.map((c) => (
                <tr key={c.id}>
                  <td>{COMMAND_LABELS[c.type] ?? c.type}</td>
                  <td><CommandStatusBadge status={c.status} /></td>
                  <td className="nowrap">{timeAgo(c.createdAt)}</td>
                  <td className="small muted break">{c.result ? JSON.stringify(c.result) : ''}</td>
                </tr>
              ))}
              {!d.commands.length && <tr><td colSpan={4} className="muted">No commands sent yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function ScreenshotCard({ device: d, canEdit, reload }: { device: DeviceDetail; canEdit: boolean; reload: () => Promise<void> }) {
  const toast = useToast();
  const [waiting, setWaiting] = useState(false);
  const baseline = useRef<string | null>(null);
  const deadline = useRef(0);

  // While waiting, poll faster until a newer screenshot arrives (max 90 s).
  useEffect(() => {
    if (!waiting) return;
    if (d.screenshotAt && d.screenshotAt !== baseline.current) {
      setWaiting(false);
      return;
    }
    const t = setInterval(() => {
      if (Date.now() > deadline.current) {
        setWaiting(false);
        toast('Screenshot not received yet — the screen may be offline', 'info');
      } else void reload();
    }, 3000);
    return () => clearInterval(t);
  }, [waiting, d.screenshotAt, reload, toast]);

  const capture = async () => {
    try {
      baseline.current = d.screenshotAt;
      deadline.current = Date.now() + 90_000;
      await api.sendCommand(d.id, 'screenshot');
      setWaiting(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Card
      title="Screenshot"
      actions={canEdit && (
        <Button size="sm" variant="secondary" onClick={capture} loading={waiting}>{waiting ? 'Waiting for screen…' : 'Capture now'}</Button>
      )}
    >
      {d.screenshotUrl ? (
        <a href={d.screenshotUrl} target="_blank" rel="noreferrer">
          <img className="screenshot" src={d.screenshotUrl} alt={`Screenshot of ${d.name}`} />
        </a>
      ) : (
        <div className="screenshot screenshot-empty">No screenshot yet</div>
      )}
      <p className="muted small">{d.screenshotAt ? `Taken ${formatDateTime(d.screenshotAt)}` : ''}</p>
    </Card>
  );
}

function UpdateAppButton({ onSend }: { onSend: (releaseId: number | null) => Promise<void> }) {
  const releases = useAsync(() => api.releases(), []);
  const [releaseId, setReleaseId] = useState<number | null>(null);
  const ready = (releases.data?.items ?? []).filter((r) => r.status === 'ready');
  return (
    <ConfirmButton
      title="Update player app?"
      confirmLabel="Install update"
      onConfirm={() => onSend(releaseId)}
      message={
        <>
          The app downloads and silently installs the APK, then restarts.
          <select className="input mt" value={releaseId ?? ''} onChange={(e) => setReleaseId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Latest release</option>
            {ready.map((r) => (
              <option key={r.id} value={r.id}>{r.versionName} (code {r.versionCode})</option>
            ))}
          </select>
        </>
      }
    >
      Update app
    </ConfirmButton>
  );
}

/** Points the screen at another server (e.g. test → live). It re-pairs there with a new code. */
function MoveServerButton({ onSend }: { onSend: (url: string) => Promise<void> }) {
  const [url, setUrl] = useState('https://');
  const valid = /^https?:\/\/[^\s/?#]+[^\s?#]*$/.test(url.trim());
  return (
    <ConfirmButton
      title="Move screen to another server?"
      confirmLabel="Move screen"
      danger
      onConfirm={() => {
        if (!valid) throw new Error('Enter a full address starting with http:// or https://');
        return onSend(url.trim());
      }}
      message={
        <>
          The screen checks that the new server answers, then switches to it and shows a new pairing code there.
          It disappears from this dashboard — pair it on the new server.
          <input className="input mt" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://signage.example.com" />
        </>
      }
    >
      Move to server…
    </ConfirmButton>
  );
}

/** The screen's live "scan to advertise" QR. Each screen has a unique code so leads are tagged to it. */
function AdvertiseCard({ device: d, canEdit, reload }: { device: DeviceDetail; canEdit: boolean; reload: () => Promise<void> }) {
  const toast = useToast();
  const [enabled, setEnabled] = useState(d.submissionEnabled);
  const url = d.submissionUrl;

  const toggle = async (on: boolean) => {
    setEnabled(on);
    try {
      await api.updateDevice(d.id, { submissionEnabled: on });
      toast(on ? 'QR enabled — it shows on the screen within ~30 s' : 'QR disabled');
      await reload();
    } catch {
      setEnabled(!on);
      toast('Could not change the QR setting', 'error');
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      toast('Could not copy', 'error');
    }
  };

  return (
    <Card title="Advertise on this screen (QR)">
      <div className="advertise-grid">
        <div className="advertise-qr">
          {url && enabled ? <Qr value={url} size={200} /> : <div className="qr-skeleton" style={{ width: 200, height: 200, display: 'grid', placeItems: 'center' }}><span className="muted small">QR off</span></div>}
        </div>
        <div className="grow min0">
          <p className="muted">
            A business owner scans this code, fills in a short form and uploads a trial ad (image, or video up to 1 minute).
            It arrives under <Link to="/leads">Leads</Link>. Approve it and it plays once on this screen.
          </p>
          <label className="switch-row">
            <input type="checkbox" className="switch" checked={enabled} disabled={!canEdit} onChange={(e) => void toggle(e.target.checked)} />
            <span><strong>{enabled ? 'QR live on screen' : 'QR hidden'}</strong></span>
          </label>
          {url && (
            <>
              <div className="field-label mt">Public link</div>
              <code className="code-inline break">{url}</code>
              <div className="link-row">
                <Button size="sm" variant="secondary" onClick={copy}>Copy link</Button>
                <Button size="sm" variant="secondary" href={url} target="_blank" rel="noreferrer">Open form</Button>
                {canEdit && (
                  <ConfirmButton
                    size="sm"
                    variant="secondary"
                    title="Generate a new QR code?"
                    message="The old QR code and link stop working immediately. Reprint anything that shows the old code."
                    confirmLabel="Regenerate"
                    danger
                    onConfirm={async () => {
                      await api.rotateSubmissionToken(d.id);
                      toast('New QR code generated');
                      await reload();
                    }}
                  >
                    Regenerate
                  </ConfirmButton>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

function hoursLabel(h: number): string {
  return `${h.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;
}

const HEALTH_TONE = { good: 'ok', fair: 'warn', poor: 'bad' } as const;
const HEALTH_TEXT = { good: 'Good', fair: 'Fair', poor: 'Needs attention' } as const;

/** Overall TV health score with the reasons behind it, and how long the TV was reachable / showing ads. */
function TvHealthCard({ device: d }: { device: DeviceDetail }) {
  const h = d.health;
  if (!h) return null;
  const rows: { label: string; key: 'h24' | 'd7' | 'd30' }[] = [
    { label: 'Last 24 hours', key: 'h24' },
    { label: 'Last 7 days', key: 'd7' },
    { label: 'Last 30 days', key: 'd30' },
  ];
  return (
    <Card title="TV health" actions={<Badge tone={HEALTH_TONE[h.level]} dot>{HEALTH_TEXT[h.level]}</Badge>}>
      <div className="health-grid">
        <div className="health-score">
          <div className={`health-score-num tone-${HEALTH_TONE[h.level]}`}>{h.score}<span>/100</span></div>
          <div className="health-meter" aria-hidden><div className={`health-meter-fill tone-${HEALTH_TONE[h.level]}`} style={{ width: `${h.score}%` }} /></div>
          <ul className="health-factors">
            {h.factors.map((f) => (
              <li key={f.key}>
                <span className="grow"><strong>{f.label}</strong> <span className="muted small">{f.note}</span></span>
                <span className="mono small">{f.points}/{f.max}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="table-wrap">
          <table className="table table-compact">
            <thead><tr><th>Period</th><th>TV reachable</th><th>Ads playing</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.label}</td>
                  <td>{hoursLabel(h.onlineHours[r.key])}</td>
                  <td>{hoursLabel(h.playingHours[r.key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            “Reachable” is time the TV was in contact with the server. “Ads playing” is total ad play time recorded by the TV
            (it catches up once the TV is back online).
            {h.onlinePct24h != null && <> Reachable {h.onlinePct24h}% of the last 24 hours.</>}
          </p>
        </div>
      </div>
    </Card>
  );
}

/** Change the TV's Wi-Fi remotely: pick one of the networks the TV can see, enter the password, connect. */
function WifiCard({ device: d, reload }: { device: DeviceDetail; reload: () => Promise<void> }) {
  const toast = useToast();
  const { busy, error, run } = useAction();
  const [selected, setSelected] = useState<string | null>(null); // a scanned name, or OTHER
  const [other, setOther] = useState('');
  const [password, setPassword] = useState('');
  const [hidden, setHidden] = useState(false);
  const [show, setShow] = useState(false);
  const OTHER = '\u0000other';

  const [scanning, setScanning] = useState(false);
  const scanCmd = d.commands.find((c) => c.type === 'scan_wifi');
  const scanId = useRef<number | null>(null);

  // After "Scan now": poll until the TV has answered the scan command (or ~75 s), then stop.
  useEffect(() => {
    if (!scanning) return;
    const started = Date.now();
    const t = window.setInterval(() => {
      if (Date.now() - started > 75_000) { setScanning(false); toast('The TV did not answer the scan. It may be offline.'); return; }
      void reload();
    }, 3000);
    return () => window.clearInterval(t);
  }, [scanning, reload, toast]);
  useEffect(() => {
    if (scanning && scanCmd && scanCmd.id === scanId.current && (scanCmd.status === 'done' || scanCmd.status === 'failed')) {
      setScanning(false);
      if (scanCmd.status === 'failed') toast('The TV could not scan for networks');
    }
  }, [scanning, scanCmd, toast]);

  const scanNow = async () => {
    const r = await run(() => api.sendCommand(d.id, 'scan_wifi'));
    if (r) {
      scanId.current = (r as { id?: number }).id ?? null;
      setScanning(true);
    }
  };

  const last = d.commands.find((c) => c.type === 'set_wifi');
  const inFlight = last && (last.status === 'pending' || last.status === 'sent');
  const ssid = selected === OTHER ? other.trim() : selected ?? '';
  const pwBad = password.length > 0 && (password.length < 8 || password.length > 63);
  const bars = (rssi: number) => (rssi >= -55 ? 4 : rssi >= -67 ? 3 : rssi >= -75 ? 2 : 1);

  const pick = (name: string) => {
    setSelected(name);
    setPassword('');
    setHidden(false);
  };

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    if (!ssid || pwBad) return;
    const r = await run(() => api.sendCommand(d.id, 'set_wifi', { ssid, password, hidden: selected === OTHER && hidden }));
    if (r) {
      toast(`Connecting the TV to “${ssid}” — it applies within ~30 s`);
      setPassword('');
      setSelected(null);
      await reload();
    }
  };

  return (
    <Card
      title="Wi-Fi / network"
      actions={<Button size="sm" variant="secondary" disabled={scanning || busy} onClick={() => void scanNow()}>{scanning ? 'Scanning…' : 'Scan now'}</Button>}
    >
      <dl className="kv">
        <dt>Connected to</dt><dd>{d.wifiSsid ?? '—'} <span className="muted small">{d.wifiSsid ? signalLabel(d.wifiRssi) : ''}</span></dd>
        <dt>TV IP address</dt><dd>{d.ipAddress ?? '—'}</dd>
      </dl>

      <div className="field-label mt">Networks the TV can see</div>
      {d.wifiNetworks.length ? (
        <ul className="wifi-list" role="listbox" aria-label="Nearby Wi-Fi networks">
          {d.wifiNetworks.map((n) => (
            <li key={n.ssid}>
              <button type="button" role="option" aria-selected={selected === n.ssid}
                className={`wifi-item${selected === n.ssid ? ' is-selected' : ''}`} onClick={() => pick(n.ssid)}>
                <span className="wifi-bars" aria-hidden>
                  {[1, 2, 3, 4].map((i) => <i key={i} className={i <= bars(n.rssi) ? 'on' : ''} style={{ height: 4 + i * 3 }} />)}
                </span>
                <span className="grow wifi-name">{n.ssid}</span>
                {n.ssid === d.wifiSsid && <Badge tone="ok">Connected</Badge>}
                <span className="muted small">{n.rssi} dBm</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" role="option" aria-selected={selected === OTHER}
              className={`wifi-item${selected === OTHER ? ' is-selected' : ''}`} onClick={() => pick(OTHER)}>
              <span className="grow wifi-name">Other / hidden network…</span>
            </button>
          </li>
        </ul>
      ) : (
        <div className="wifi-empty">
          <p className="small">
            No list from the TV yet. It appears after the TV (running app 1.2.0 or newer) sends its next check-in, and needs the
            TV's location permission. You can still enter a network name below.
          </p>
          <Button size="sm" variant="secondary" onClick={() => pick(OTHER)}>Enter a network name</Button>
        </div>
      )}

      {selected && (
        <form className="form mt" onSubmit={connect}>
          {error && <div className="alert alert-error">{error}</div>}
          {selected === OTHER && (
            <Field label="Wi-Fi name">
              <input className="input" required autoFocus maxLength={32} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Network name" autoComplete="off" />
            </Field>
          )}
          <Field label={`Password for ${ssid || 'the network'}`} hint="Leave empty for an open network. Same network + new password = change the password.">
            <div className="input-row">
              <input className="input" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="Wi-Fi password" autoFocus={selected !== OTHER} />
              <Button type="button" size="sm" variant="secondary" onClick={() => setShow((v) => !v)}>{show ? 'Hide' : 'Show'}</Button>
            </div>
            {pwBad && <span className="small tone-bad">Wi-Fi passwords are 8–63 characters.</span>}
          </Field>
          {selected === OTHER && (
            <label className="switch-row">
              <input type="checkbox" className="switch" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
              <span><strong>Hidden network</strong> <span className="small">— the name isn't broadcast</span></span>
            </label>
          )}
          <div className="form-actions">
            <Button type="submit" loading={busy || !!inFlight} disabled={!ssid || pwBad}>{inFlight ? 'Waiting for the TV…' : `Connect to ${ssid || 'network'}`}</Button>
          </div>
        </form>
      )}

      <p className="muted small mt">
        The TV must be online to get this. It tests the new network for up to ~60 s and keeps it only if it can still reach the server;
        otherwise it switches back to the old network. If the TV is already offline, change its Wi-Fi on the TV itself (admin screen).
      </p>
      {last && last.status !== 'pending' && last.status !== 'sent' && (
        <p className={`small ${last.status === 'failed' ? 'tone-bad' : 'muted'}`}>
          Last change: {last.status}{last.status === 'failed' && last.result && 'error' in last.result ? ` — ${String(last.result.error)}` : ''} ({timeAgo(last.completedAt ?? last.createdAt)})
        </p>
      )}
    </Card>
  );
}

/** One-time code for the person at the TV: needed to leave the player or open its hidden admin screen. */
function AccessCodeCard({ device: d, reload }: { device: DeviceDetail; reload: () => Promise<void> }) {
  const toast = useToast();
  if (d.exitCode == null) return null;
  const rotate = async () => {
    await api.rotateExitCode(d.id);
    toast('New code generated');
    await reload();
  };
  return (
    <Card title="TV access code">
      <div className="access-code" aria-label={`Access code ${d.exitCode}`}>{d.exitCode.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>
      <p className="muted small">
        Tell this to the person at the TV. On the remote press <strong>OK 5 times</strong>, type the code, then choose{' '}
        <em>Settings</em> (Wi-Fi, server…) or <em>Exit to TV home</em>. It works <strong>once</strong>; a new code appears here
        automatically after it's used (within a minute or so once the TV is online).
      </p>
      <div className="form-actions">
        <ConfirmButton size="sm" variant="secondary" title="Generate a new code?" message="The current code stops working immediately." confirmLabel="Generate" onConfirm={rotate}>
          Generate new code
        </ConfirmButton>
      </div>
    </Card>
  );
}

function HealthChart({ device: d }: { device: DeviceDetail }) {
  const points = [...d.heartbeats]
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
    .map((h) => ({
      time: new Date(h.receivedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
      freeMb: h.freeStorageMb,
      rssi: h.wifiRssi,
    }));
  if (points.length < 2) return null;
  return (
    <Card title="Health (last heartbeats)">
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--slate-150)" />
            <XAxis dataKey="time" {...chartAxis} />
            <YAxis yAxisId="mb" {...chartAxis} width={50} />
            <YAxis yAxisId="rssi" orientation="right" {...chartAxis} width={40} domain={[-100, -20]} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--violet-300)' }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Line yAxisId="mb" type="monotone" dataKey="freeMb" name="Free storage (MB)" stroke="var(--primary)" dot={false} />
            <Line yAxisId="rssi" type="monotone" dataKey="rssi" name="Wi-Fi (dBm)" stroke="var(--ok)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function SettingsCard({ device: d, reload }: { device: DeviceDetail; reload: () => Promise<void> }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { lookups } = useLookups();
  const { busy, error, run } = useAction();
  const [name, setName] = useState(d.name);
  const [venueId, setVenueId] = useState(d.venueId);
  const [groupId, setGroupId] = useState(d.groupId);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.updateDevice(d.id, { name: name.trim(), venueId, groupId }));
    if (r) {
      toast('Screen saved');
      await reload();
    }
  };

  const toggleDisabled = async () => {
    await api.updateDevice(d.id, { status: d.status === 'disabled' ? 'active' : 'disabled' });
    await reload();
  };

  const [sound, setSound] = useState(d.soundEnabled);
  const toggleSound = async (on: boolean) => {
    setSound(on);
    try {
      await api.updateDevice(d.id, { soundEnabled: on });
      toast(on ? 'Sound on — the screen updates within ~30 s' : 'Sound off — the screen updates within ~30 s');
      await reload();
    } catch {
      setSound(!on);
      toast('Could not change sound');
    }
  };

  // Volume: null = leave the TV's own volume alone; otherwise 0–100 %, saved when the slider is released.
  const [volume, setVolume] = useState<number | null>(d.volume);
  const saveVolume = async (v: number | null) => {
    try {
      await api.updateDevice(d.id, { volume: v });
      toast(v == null ? 'Volume control off — the TV keeps its own volume' : `Volume ${v}% — the screen updates within ~30 s`);
      await reload();
    } catch {
      setVolume(d.volume);
      toast('Could not change volume');
    }
  };

  return (
    <Card title="Settings">
      <form className="form" onSubmit={save}>
        {error && <div className="alert alert-error">{error}</div>}
        <label className="switch-row">
          <input type="checkbox" className="switch" checked={sound} onChange={(e) => toggleSound(e.target.checked)} />
          <span><strong className="inline-icon">{sound ? <><Volume2 size={16} aria-hidden /> Sound on</> : <><VolumeX size={16} aria-hidden /> Sound off</>}</strong> <span className="small">— video ads on this screen play {sound ? 'with' : 'without'} audio</span></span>
        </label>
        <label className="switch-row">
          <input type="checkbox" className="switch" checked={volume != null}
            onChange={(e) => { const v = e.target.checked ? 50 : null; setVolume(v); void saveVolume(v); }} />
          <span><strong>Set TV volume</strong> <span className="small">— {volume == null ? 'off: the TV keeps its own volume' : `${volume}% of the TV's maximum`}</span></span>
        </label>
        {volume != null && (
          <input type="range" min={0} max={100} step={5} value={volume} aria-label="TV volume"
            onChange={(e) => setVolume(Number(e.target.value))}
            onMouseUp={(e) => void saveVolume(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => void saveVolume(Number((e.target as HTMLInputElement).value))}
            onKeyUp={(e) => void saveVolume(Number((e.target as HTMLInputElement).value))} />
        )}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Venue"><IdSelect options={lookups.venues} value={venueId} onChange={setVenueId} /></Field>
        <Field label="Group"><IdSelect options={lookups.groups} value={groupId} onChange={setGroupId} /></Field>
        <div className="form-actions">
          {d.status !== 'pending' && (
            <ConfirmButton
              title={d.status === 'disabled' ? 'Enable screen?' : 'Disable screen?'}
              message={d.status === 'disabled' ? 'The screen will sync again.' : 'The screen keeps playing cached content but stops receiving updates.'}
              onConfirm={toggleDisabled}
            >
              {d.status === 'disabled' ? 'Enable' : 'Disable'}
            </ConfirmButton>
          )}
          <ConfirmButton
            danger
            title="Delete screen?"
            message="The device token is revoked. The screen must be paired again."
            confirmLabel="Delete"
            onConfirm={async () => {
              await api.deleteDevice(d.id);
              toast('Screen deleted');
              navigate('/screens');
            }}
          >
            Delete
          </ConfirmButton>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
        </div>
      </form>
    </Card>
  );
}

const adLengthMs = (ad: Ad) => (ad.type === 'video' ? ad.durationMs ?? 0 : ad.defaultDurationMs);

/** What this screen plays right now: the loop built from the ads that target it (same logic as the players). */
function LoopCard({ device: d, reload }: { device: DeviceDetail; reload: () => Promise<void> }) {
  const { lookups } = useLookups();
  const timezone = lookups.venues.find((v) => v.id === d.venueId)?.timezone ?? 'UTC';
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const { loop, inactive } = useMemo(() => {
    const now = nowParts(new Date(), timezone);
    const rot = d.ads.filter((ad) => ad.run).map((ad) => ({ ...ad.run, adId: ad.id, ad }));
    const active = rot.filter((r) => isActive(r, now));
    return {
      loop: buildLoop(active).map((r) => r.ad),
      inactive: rot.filter((r) => !active.includes(r)).map((r) => r.ad),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.ads, timezone, tick]);

  const totalMs = loop.reduce((sum, ad) => sum + adLengthMs(ad), 0);

  return (
    <Card title="Ads in this screen's loop" actions={<ChooseAdsButton device={d} onSaved={reload} />}>
      {!d.ads.length ? (
        <p className="muted">No ads are playing on this screen. Click <strong>Choose ads</strong> to pick which ads play here.</p>
      ) : (
        <>
          <p className="muted small">
            Right now ({timezone}): {loop.length ? <>{loop.length} plays per loop · loop length <strong>{formatDuration(totalMs)}</strong></> : 'nothing scheduled — the screen shows its idle screen.'}
          </p>
          {!!loop.length && (
            <ol className="loop-list">
              {loop.map((ad, i) => (
                <li key={i} className={`loop-item ${ad.id === d.currentAdId && loop.findIndex((x) => x.id === ad.id) === i ? 'now' : ''}`}>
                  <AdLink ad={ad} className="grow ellipsis strong" />
                  <span className="muted small nowrap">P{ad.run.priority} · {formatDuration(adLengthMs(ad))}</span>
                </li>
              ))}
            </ol>
          )}
          {!!inactive.length && (
            <>
              <h3 className="subhead">Targeted, but not on right now</h3>
              <ul className="list">
                {inactive.map((ad) => (
                  <li key={ad.id} className="list-row">
                    <div className="grow">
                      <AdLink ad={ad} className="strong" />
                      <div className="muted small">
                        {whenSummary(ad.run)}
                        {formatDateRange(ad.run.startDate, ad.run.endDate) ? ` · ${formatDateRange(ad.run.startDate, ad.run.endDate)}` : ''}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Card>
  );
}

/** Does the ad's targeting include this screen (all screens, its group, or directly)? */
const targetsScreen = (ad: Ad, d: { id: number; groupId: number | null; venueId: number | null }) =>
  ad.run.targetAll || ad.run.deviceIds.includes(d.id) ||
  (d.groupId != null && ad.run.groupIds.includes(d.groupId)) ||
  (d.venueId != null && (ad.run.venueIds ?? []).includes(d.venueId));

/**
 * Pick exactly which ads play on this screen. Ticking adds the screen to the ad's targets (and sets a paused ad
 * to Playing). Unticking an ad that targets "All screens" or a group turns it into an explicit list of the
 * other screens, so it keeps playing everywhere else.
 */
function ChooseAdsButton({ device: d, onSaved }: { device: DeviceDetail; onSaved: () => Promise<void> }) {
  const { user } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [screens, setScreens] = useState<{ id: number; groupId: number | null; venueId: number | null }[]>([]);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user?.role === 'viewer') return null;

  const openPicker = async () => {
    setOpen(true);
    setError(null);
    setAds(null);
    try {
      const [a, s] = await Promise.all([api.ads({ status: 'ready' }), api.devices()]);
      const ready = a.items.filter((x) => x.status === 'ready');
      setAds(ready);
      setScreens(s.items.filter((x) => x.status !== 'pending').map((x) => ({ id: x.id, groupId: x.groupId, venueId: x.venueId })));
      setChecked(new Set(ready.filter((x) => targetsScreen(x, d) && x.run.active).map((x) => x.id)));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const toggle = (id: number) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const runFor = (ad: Ad, on: boolean): Partial<Ad['run']> | null => {
    const wasOn = targetsScreen(ad, d) && ad.run.active;
    if (on === wasOn) return null;
    if (on) {
      return targetsScreen(ad, d)
        ? { active: true }
        : { active: true, deviceIds: [...ad.run.deviceIds, d.id] };
    }
    // Remove this screen, keep every other screen the ad currently reaches.
    const others = ad.run.targetAll
      ? screens.filter((s) => s.id !== d.id).map((s) => s.id)
      : [...new Set([...ad.run.deviceIds, ...screens.filter((s) => (s.groupId != null && ad.run.groupIds.includes(s.groupId)) || (s.venueId != null && (ad.run.venueIds ?? []).includes(s.venueId))).map((s) => s.id)])].filter((id) => id !== d.id);
    return others.length ? { targetAll: false, groupIds: [], venueIds: [], deviceIds: others } : { active: false };
  };

  const save = async () => {
    if (!ads) return;
    setBusy(true);
    setError(null);
    try {
      let changed = 0;
      for (const ad of ads) {
        const run = runFor(ad, checked.has(ad.id));
        if (run) {
          await api.updateAd(ad.id, { run });
          changed++;
        }
      }
      setOpen(false);
      toast(changed ? `Updated ${changed} ad${changed > 1 ? 's' : ''} — the screen updates within ~30 s` : 'No changes');
      await onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const groups = new Map<string, Ad[]>();
  for (const ad of ads ?? []) {
    const k = ad.advertiserName ?? 'Unassigned';
    groups.set(k, [...(groups.get(k) ?? []), ad]);
  }

  return (
    <>
      <Button size="sm" variant="primary" onClick={openPicker}>Choose ads</Button>
      {open && (
        <Modal
          title={`Ads on ${d.name}`}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={save} loading={busy} disabled={!ads}>Save</Button>
            </>
          }
        >
          {error && <div className="alert alert-error">{error}</div>}
          {!ads ? (
            <Loading />
          ) : !ads.length ? (
            <p className="muted">No ads yet. Add one from an <Link to="/advertisers">advertiser</Link>.</p>
          ) : (
            <>
              <p className="muted small">Ticked ads play on this screen. Other screens are not affected.</p>
              {[...groups.entries()].map(([name, list]) => (
                <div key={name} className="pick-group">
                  <h3 className="subhead">{name}</h3>
                  {list.map((ad) => (
                    <label key={ad.id} className="check-row">
                      <input type="checkbox" checked={checked.has(ad.id)} onChange={() => toggle(ad.id)} />
                      <span className="grow">
                        {ad.refCode && <span className="ref-code">{ad.refCode}</span>} {ad.title} <span className="muted small">· {ad.type === 'video' ? 'video' : 'photo'}{!ad.run.active ? ' · paused (ticking sets it to Playing)' : ''}</span>
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

/** Ad title linking to its advertiser's page (where the ad is edited). */
function AdLink({ ad, className }: { ad: Ad; className?: string }) {
  return ad.advertiserId ? (
    <Link className={className} to={`/advertisers/${ad.advertiserId}`}>{ad.title}</Link>
  ) : (
    <span className={className}>{ad.title}</span>
  );
}
