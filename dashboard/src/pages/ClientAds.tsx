import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DatePicker } from '../components/DatePicker';
import {
  BarChart3, Clock, Download, Image as ImageIcon, Monitor, MoreVertical, Play, Plus, Radio, TrendingUp, UploadCloud,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage, uploadToUrl } from '../api';
import { useAsync } from '../hooks';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES, probeMedia, titleFromFilename, validateFile } from '../media';
import type { ClientAd, ClientMe } from '../types';
import { Badge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { ConfirmButton } from '../components/ConfirmButton';
import { Card, Empty, ErrorBox, Field, Loading, PageHeader, Sparkline, Stat, chartAxis } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  classNames, clientAdStatus, daysAgo, downloadBlob, formatBytes, formatDateRange, formatDateTime,
  formatDuration, isoDate, localToday, screensLabel,
} from '../utils';

type ChartRange = 7 | 14 | 30;
const RANGES: ChartRange[] = [7, 14, 30];
const maxMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

/** Client portal home: campaigns overview, plays chart, screens breakdown, ads list & upload. */
export function ClientAdsPage() {
  const toast = useToast();
  const me = useAsync(() => api.client.me(), []);
  const ads = useAsync(() => api.client.ads(), [], 60_000);
  const screens = useAsync(() => api.client.screens(), []);
  const [range, setRange] = useState<ChartRange>(14);
  const from = useMemo(() => daysAgo(range - 1), [range]);
  const to = useMemo(() => isoDate(new Date()), []);
  const from7 = useMemo(() => daysAgo(6), []);

  const byDay = useAsync(() => api.client.report({ from, to, groupBy: 'day' }), [from, to]);
  const last7 = useAsync(() => api.client.report({ from: from7, to, groupBy: 'day' }), [from7, to]);
  const byDevice = useAsync(() => api.client.report({ from, to, groupBy: 'device' }), [from, to]);

  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<ClientAd | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);

  useEffect(() => {
    if (menuId === null) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  const list = ads.data?.items ?? [];
  const counts = useMemo(() => {
    const c = { active: 0, pending: 0, rejected: 0, plays: 0 };
    for (const ad of list) {
      const s = clientAdStatus(ad);
      if (s.label === 'Live' || s.label === 'Approved') c.active++;
      if (ad.reviewStatus === 'pending') c.pending++;
      if (ad.reviewStatus === 'rejected') c.rejected++;
      c.plays += ad.plays30d;
    }
    return c;
  }, [list]);

  const series = useMemo(() => {
    const map = new Map((byDay.data?.rows ?? []).map((r) => [String(r.key).slice(0, 10), r.plays]));
    const out: { label: string; plays: number }[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    for (let i = 0; i < range; i++) {
      const k = isoDate(d);
      out.push({
        label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
        plays: map.get(k) ?? 0,
      });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }, [byDay.data, from, range]);

  const last7Series = useMemo(() => (last7.data?.rows ?? []).map((r) => r.plays), [last7.data]);
  const last7Total = last7.data?.totals.plays ?? 0;
  const totalPlays = byDay.data?.totals.plays ?? counts.plays;
  const screenCount = screens.data?.items.length ?? byDevice.data?.rows.length ?? 0;
  const deviceRows = (byDevice.data?.rows ?? []).slice(0, 5);
  const maxDevicePlays = Math.max(...deviceRows.map((r) => r.plays), 1);

  const downloadReport = async () => {
    try {
      downloadBlob(await api.client.reportCsv({ from, to }), `elb-report-${from}-${to}.csv`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <>
      <ClientHeader
        me={me.data}
        actions={
          <>
            <Button variant="secondary" onClick={downloadReport}>
              <Download size={16} aria-hidden /> Download report
            </Button>
            <Button variant="primary" onClick={() => setUploading(true)}>
              <Plus size={16} aria-hidden /> New ad
            </Button>
          </>
        }
      />
      <ErrorBox error={ads.error ?? me.error} onRetry={ads.reload} />

      {/* 5-card single-row KPI strip */}
      <div className="stats-grid stats-grid-5">
        <Stat
          icon={Radio}
          label="Active ads"
          value={ads.data ? counts.active : '—'}
          tone={counts.active ? 'ok' : undefined}
          hint={counts.active ? 'Live or scheduled' : 'No active ads'}
        />
        <Stat
          icon={Clock}
          label="Pending approval"
          value={ads.data ? counts.pending : '—'}
          tone={counts.pending ? 'warn' : undefined}
          hint={counts.pending ? 'In review queue' : 'All reviewed'}
        />
        <Stat
          icon={Play}
          label="Total plays"
          value={ads.data ? totalPlays : '—'}
          hint={`Last ${range} days`}
        >
          <Sparkline values={series.slice(-7).map((p) => p.plays)} />
        </Stat>
        <Stat
          icon={Monitor}
          label="Screens"
          value={screens.data ? screenCount : '—'}
          hint="Available network"
        />
        <Stat
          icon={TrendingUp}
          label="Last 7 days"
          value={last7.data ? last7Total : '—'}
          delta={last7Total > 0 ? '+live' : undefined}
          hint="Verified plays"
        >
          <Sparkline values={last7Series.length >= 2 ? last7Series : [0, 0]} />
        </Stat>
      </div>

      {/* Plays chart + Plays by screen */}
      <div className="grid-main">
        <Card
          title={<>Plays <em>performance</em></>}
          icon={BarChart3}
          subtitle={`${totalPlays.toLocaleString()} plays over the last ${range} days`}
          actions={
            <div className="segmented segmented-tight" role="group" aria-label="Date range">
              {RANGES.map((r) => (
                <button key={r} type="button" className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
                  {r}D
                </button>
              ))}
            </div>
          }
        >
          {byDay.loading && !byDay.data ? (
            <div className="skeleton" style={{ height: 220 }} aria-hidden />
          ) : (
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={series} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="clientPlaysFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--violet-500)" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="var(--violet-500)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" {...chartAxis} interval="preserveStartEnd" minTickGap={10} />
                  <YAxis {...chartAxis} width={44} allowDecimals={false} />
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
                  <Area type="monotone" dataKey="plays" stroke="var(--violet-600)" strokeWidth={2.4} fill="url(#clientPlaysFill)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title={<>Plays by <em>screen</em></>} icon={Monitor} subtitle={`Top venues · ${range}D`}>
          {byDevice.loading && !byDevice.data ? (
            <div className="skeleton" style={{ height: 200 }} aria-hidden />
          ) : !deviceRows.length ? (
            <Empty icon={Monitor} title="No screen plays yet">
              Plays appear by screen once your approved ad airs.
            </Empty>
          ) : (
            <ul className="hbars-list">
              {deviceRows.map((row) => (
                <li key={row.key}>
                  <div className="hbar-head">
                    <span className="ellipsis">{row.label}</span>
                    <b className="mono">{row.plays.toLocaleString()}</b>
                  </div>
                  <div className="bar-inline">
                    <div style={{ width: `${Math.max(4, Math.round((row.plays / maxDevicePlays) * 100))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Campaigns / Ads table */}
      <Card
        title={<>Your <em>ads</em></>}
        subtitle="Click any campaign to preview creative, schedule and approval notes."
        className="card-flush"
      >
        {ads.loading && !ads.data ? (
          <div style={{ padding: '1.25rem' }}><Loading /></div>
        ) : !list.length ? (
          <div style={{ padding: '1.25rem' }}>
            <Empty
              icon={ImageIcon}
              title="No ads uploaded yet"
              action={
                <Button variant="primary" onClick={() => setUploading(true)}>
                  <Plus size={16} aria-hidden /> New ad
                </Button>
              }
            >
              Send your first photo or video for review to get on air.
            </Empty>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table table-responsive">
              <thead>
                <tr>
                  <th>Creative</th>
                  <th>Ref code</th>
                  <th>Status</th>
                  <th>Screens</th>
                  <th>Schedule</th>
                  <th className="num">Plays (30d)</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {list.map((ad) => {
                  const st = clientAdStatus(ad);
                  const isLive = st.label === 'Live';
                  const chipTone = isLive ? 'ok' : st.tone;
                  return (
                    <tr key={ad.id} className="row-click" onClick={() => setOpen(ad)}>
                      <td data-label="Creative">
                        <div className="ad-row-cell">
                          <div className="ad-row-thumb"><Thumb ad={ad} /></div>
                          <div className="min0">
                            <div className="strong ellipsis">{ad.title}</div>
                            <div className="muted small">
                              {ad.type === 'video' ? `Video · ${formatDuration(ad.durationMs)}` : 'Photo'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Ref code">
                        {ad.refCode ? <span className="ref-code">{ad.refCode}</span> : <span className="muted">—</span>}
                      </td>
                      <td data-label="Status">
                        <Badge tone={chipTone} dot={isLive}>{st.label}</Badge>
                      </td>
                      <td data-label="Screens" className="small muted">{screensLabel(ad.targetAll, ad.screens)}</td>
                      <td data-label="Schedule" className="small muted nowrap">{formatDateRange(ad.startDate, ad.endDate) || 'Any time'}</td>
                      <td data-label="Plays (30d)" className="num mono">{ad.plays30d.toLocaleString()}</td>
                      <td className="row-actions" onClick={(e) => e.stopPropagation()}>
                        <div className="kebab-wrap">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Actions for ${ad.title}`}
                            aria-expanded={menuId === ad.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuId((cur) => (cur === ad.id ? null : ad.id));
                            }}
                          >
                            <MoreVertical size={16} aria-hidden />
                          </button>
                          {menuId === ad.id && (
                            <div className="kebab-menu" role="menu">
                              <button type="button" role="menuitem" onClick={() => { setMenuId(null); setOpen(ad); }}>
                                View details
                              </button>
                              {ad.reviewStatus !== 'approved' && (
                                <ConfirmButton
                                  asLink
                                  className="kebab-danger"
                                  danger
                                  title="Withdraw this ad?"
                                  confirmLabel="Withdraw"
                                  message={ad.reviewStatus === 'pending' ? 'It will be removed from the review queue.' : 'It will be removed from your list.'}
                                  onConfirm={async () => {
                                    await api.client.withdraw(ad.id);
                                    toast('Ad withdrawn');
                                    setMenuId(null);
                                    await ads.reload();
                                  }}
                                >
                                  Withdraw
                                </ConfirmButton>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {uploading && (
        <ClientUploadForm onClose={() => setUploading(false)} onSaved={async () => { setUploading(false); await ads.reload(); }} />
      )}
      {open && <ClientAdDetail ad={open} onClose={() => setOpen(null)} onChanged={async () => { setOpen(null); await ads.reload(); }} />}
    </>
  );
}

export function ClientHeader({ me, actions, title }: { me?: ClientMe; actions?: ReactNode; title?: ReactNode }) {
  const brandName = me?.advertiser.name;
  const heading = title ?? (
    brandName ? (
      <>Welcome back, <em>{brandName}</em></>
    ) : (
      <>Your <em>campaigns</em></>
    )
  );
  return (
    <PageHeader
      eyebrow="ADVERTISER PORTAL"
      meta={me?.advertiser.code ? <span className="ref-code ref-code-lg" title="Your advertiser code">{me.advertiser.code}</span> : undefined}
      title={heading}
      subtitle="Upload ads, follow their approval, and track every play across the network."
      actions={actions}
    />
  );
}

function Thumb({ ad }: { ad: ClientAd }) {
  if (!ad.url) return <div className="thumb thumb-empty">{ad.type === 'video' ? <Play size={16} aria-hidden /> : <ImageIcon size={16} aria-hidden />}</div>;
  return ad.type === 'image' ? (
    <img className="thumb" src={ad.url} alt="" loading="lazy" />
  ) : (
    <div className="thumb thumb-video">
      <video src={`${ad.url}#t=0.5`} muted preload="metadata" playsInline />
      <span className="thumb-play" aria-hidden><Play size={14} fill="currentColor" /></span>
    </div>
  );
}

function ClientAdDetail({ ad, onClose, onChanged }: { ad: ClientAd; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const st = clientAdStatus(ad);
  return (
    <Modal title={ad.title} onClose={onClose} wide>
      <div className="form">
        {ad.reviewStatus === 'rejected' && (
          <div className="alert alert-error">
            <div><strong>Not approved.</strong> {ad.reviewNote}</div>
          </div>
        )}
        {ad.reviewStatus === 'pending' && (
          <div className="alert alert-warn">Waiting for approval. Our team reviews new ads and may adjust screens or dates before it goes live.</div>
        )}
        {ad.url && (
          <div className="preview-media">
            {ad.type === 'video' ? <video src={ad.url} controls muted playsInline /> : <img src={ad.url} alt="" />}
          </div>
        )}
        <dl className="approval-facts">
          <dt>Reference</dt><dd>{ad.refCode ? <span className="ref-code">{ad.refCode}</span> : '—'}</dd>
          <dt>Status</dt><dd><Badge tone={st.tone}>{st.label}</Badge></dd>
          <dt>Screens</dt><dd>{screensLabel(ad.targetAll, ad.screens, 50)}</dd>
          <dt>Dates</dt><dd>{formatDateRange(ad.startDate, ad.endDate) || 'Any time'}</dd>
          <dt>Media</dt><dd>{ad.type === 'video' ? `Video · ${formatDuration(ad.durationMs)}` : `Photo · shows ${formatDuration(ad.defaultDurationMs)}`}</dd>
          <dt>Plays (30 days)</dt><dd>{ad.plays30d.toLocaleString()}</dd>
          <dt>Uploaded</dt><dd>{formatDateTime(ad.createdAt)}</dd>
          {ad.reviewedAt && (<><dt>Reviewed</dt><dd>{formatDateTime(ad.reviewedAt)}</dd></>)}
          {ad.clientNote && (<><dt>Your note</dt><dd className="quote">{ad.clientNote}</dd></>)}
        </dl>
        <div className="form-actions">
          {ad.reviewStatus !== 'approved' && (
            <ConfirmButton variant="ghost" className="text-bad push-left" danger title="Withdraw this ad?" confirmLabel="Withdraw"
              message={ad.reviewStatus === 'pending' ? 'It will be removed from the review queue.' : 'It will be removed from your list.'}
              onConfirm={async () => { await api.client.withdraw(ad.id); toast('Ad withdrawn'); onChanged(); }}>
              Withdraw
            </ConfirmButton>
          )}
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Upload a photo/video and say where and when it should run; it goes to the review queue. */
function ClientUploadForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const screens = useAsync(() => api.client.screens(), []);
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [targetAll, setTargetAll] = useState(true);
  const [deviceIds, setDeviceIds] = useState<number[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploaded = useRef<{ adId: number; info: Awaited<ReturnType<typeof probeMedia>> } | null>(null);

  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);

  /** Screens grouped by location for the picker. */
  const byVenue = useMemo(() => {
    const m = new Map<string, { id: number; name: string }[]>();
    for (const s of screens.data?.items ?? []) {
      const key = [s.venueName, s.city].filter(Boolean).join(', ') || 'Other screens';
      m.set(key, [...(m.get(key) ?? []), { id: s.id, name: s.name }]);
    }
    return [...m.entries()];
  }, [screens.data]);

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    const err = validateFile(f);
    if (err) return setError(err);
    setError(null);
    uploaded.current = null;
    setFile(f);
    setFileUrl(URL.createObjectURL(f));
    if (!title.trim()) setTitle(titleFromFilename(f.name));
  };
  const toggle = (id: number) => setDeviceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Choose a photo or video.');
    if (!title.trim()) return setError('Give the ad a name.');
    if (!targetAll && !deviceIds.length) return setError('Pick at least one screen, or choose “All screens”.');
    if (startDate && endDate && startDate > endDate) return setError('The end date is before the start date.');
    setBusy(true);
    setError(null);
    try {
      if (!uploaded.current) {
        const info = await probeMedia(file);
        const target = await api.client.uploadUrl({ filename: file.name, mimeType: file.type, sizeBytes: file.size, title: title.trim() });
        setProgress(0);
        await uploadToUrl(target, file, setProgress);
        uploaded.current = { adId: target.adId, info };
      }
      setProgress(1);
      const ad = await api.client.complete(uploaded.current.adId, {
        ...uploaded.current.info,
        title: title.trim(),
        targetAll,
        deviceIds: targetAll ? [] : deviceIds,
        startDate: startDate || null,
        endDate: endDate || null,
        note: note.trim() || undefined,
      });
      toast(`Sent for approval${ad.refCode ? ` · ${ad.refCode}` : ''}`);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const isVideo = !!file?.type.startsWith('video/');

  return (
    <Modal title="Upload ad" onClose={busy ? () => {} : onClose} wide>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        {fileUrl ? (
          <div className="preview-media">
            {isVideo ? <video src={fileUrl} controls muted playsInline /> : <img src={fileUrl} alt="" />}
          </div>
        ) : (
          <button type="button" className="drop-zone" onClick={() => fileInput.current?.click()}>
            <span className="drop-icon" aria-hidden><UploadCloud size={22} /></span>
            <span>Choose a photo or video</span>
            <span className="muted small">MP4, JPG, PNG or WebP · up to {maxMb} MB · 1920×1080 (16:9) looks best</span>
          </button>
        )}
        <input ref={fileInput} type="file" accept={ACCEPTED_TYPES.join(',')} hidden onChange={(e) => pickFile(e.target.files?.[0])} />
        {file && (
          <div className="small muted">
            {file.name} ({formatBytes(file.size)}) ·{' '}
            <button type="button" className="link" disabled={busy} onClick={() => fileInput.current?.click()}>Change file</button>
          </div>
        )}

        <Field label="Ad name"><input className="input" required maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>

        <fieldset className="fieldset">
          <legend>Where would you like it to play?</legend>
          <div className="segmented">
            <button type="button" className={classNames(targetAll && 'active')} onClick={() => setTargetAll(true)}>All screens</button>
            <button type="button" className={classNames(!targetAll && 'active')} onClick={() => setTargetAll(false)}>Choose screens</button>
          </div>
          {!targetAll && (
            <div className="pick-grid">
              {screens.loading && !screens.data && <Loading />}
              {screens.data && !byVenue.length && <div className="muted small">No screens available yet.</div>}
              {byVenue.map(([venue, list]) => (
                <div key={venue} className="pick-group">
                  <div className="subhead small">{venue}</div>
                  {list.map((s) => (
                    <label key={s.id} className="checkbox">
                      <input type="checkbox" checked={deviceIds.includes(s.id)} onChange={() => toggle(s.id)} />
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="fieldset">
          <legend>When?</legend>
          <div className="form-row">
            <Field label="From date" hint="Optional"><DatePicker min={localToday()} max={endDate || undefined} value={startDate} placeholder="Any start" onChange={setStartDate} /></Field>
            <Field label="To date" hint="Optional"><DatePicker min={startDate || localToday()} value={endDate} placeholder="No end" onChange={setEndDate} /></Field>
          </div>
        </fieldset>

        <Field label="Note for our team" hint="Optional: timing preferences, offer details, anything we should know.">
          <textarea className="input" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <div className="muted small">Your ad goes to our team for approval first. You can follow its status here.</div>

        {progress != null && busy && (
          <div>
            <div className="small muted">{progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : 'Sending for approval…'}</div>
            <div className="progress"><div className="progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          </div>
        )}
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            <span>Send for approval</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
