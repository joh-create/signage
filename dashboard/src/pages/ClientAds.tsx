import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Clock, Image as ImageIcon, Play, Plus, Radio, UploadCloud, XCircle } from 'lucide-react';
import { api, errorMessage, uploadToUrl } from '../api';
import { useAsync } from '../hooks';
import { ACCEPTED_TYPES, probeMedia, titleFromFilename, validateFile } from '../media';
import type { ClientAd, ClientMe } from '../types';
import { Badge } from '../components/StatusBadge';
import { ConfirmButton } from '../components/ConfirmButton';
import { Empty, ErrorBox, Field, Loading, Stat } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { classNames, clientAdStatus, formatBytes, formatDateRange, formatDateTime, formatDuration, localToday, screensLabel } from '../utils';

/** Client portal home: their ads, approval status, and upload. */
export function ClientAdsPage() {
  const me = useAsync(() => api.client.me(), []);
  const ads = useAsync(() => api.client.ads(), [], 60_000);
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<ClientAd | null>(null);

  const list = ads.data?.items ?? [];
  const counts = useMemo(() => {
    const c = { live: 0, pending: 0, rejected: 0, plays: 0 };
    for (const ad of list) {
      const s = clientAdStatus(ad);
      if (s.label === 'Live') c.live++;
      if (ad.reviewStatus === 'pending') c.pending++;
      if (ad.reviewStatus === 'rejected') c.rejected++;
      c.plays += ad.plays30d;
    }
    return c;
  }, [list]);

  return (
    <>
      <ClientHeader me={me.data} actions={<button className="btn btn-primary btn-lg" onClick={() => setUploading(true)}><Plus size={16} aria-hidden /> Upload ad</button>} />
      <ErrorBox error={ads.error ?? me.error} onRetry={ads.reload} />

      <div className="stats-grid">
        <Stat icon={Radio} label="Live now" value={ads.data ? counts.live : '—'} tone={counts.live ? 'ok' : undefined} />
        <Stat icon={Clock} label="Waiting for approval" value={ads.data ? counts.pending : '—'} tone={counts.pending ? 'warn' : undefined} />
        <Stat icon={XCircle} label="Not approved" value={ads.data ? counts.rejected : '—'} tone={counts.rejected ? 'bad' : undefined} />
        <Stat icon={Play} label="Plays (last 30 days)" value={ads.data ? counts.plays.toLocaleString() : '—'} />
      </div>

      {ads.loading && !ads.data ? (
        <Loading />
      ) : !list.length ? (
        <Empty>No ads yet. Click “+ Upload ad” to send your first photo or video for approval.</Empty>
      ) : (
        <div className="media-grid">
          {list.map((ad) => {
            const st = clientAdStatus(ad);
            return (
              <button key={ad.id} className="media-card ad-card" onClick={() => setOpen(ad)}>
                <div className="media-thumb"><Thumb ad={ad} /></div>
                <div className="media-body">
                  {ad.refCode && <div className="ref-code">{ad.refCode}</div>}
                  <div className="strong ellipsis" title={ad.title}>{ad.title}</div>
                  <div><Badge tone={st.tone}>{st.label}</Badge></div>
                  <div className="muted small ellipsis">{screensLabel(ad.targetAll, ad.screens)}</div>
                  <div className="muted small">
                    {formatDateRange(ad.startDate, ad.endDate) || 'Any time'} · {ad.plays30d.toLocaleString()} plays (30 days)
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {uploading && (
        <ClientUploadForm onClose={() => setUploading(false)} onSaved={async () => { setUploading(false); await ads.reload(); }} />
      )}
      {open && <ClientAdDetail ad={open} onClose={() => setOpen(null)} onChanged={async () => { setOpen(null); await ads.reload(); }} />}
    </>
  );
}

export function ClientHeader({ me, actions, title }: { me?: ClientMe; actions?: React.ReactNode; title?: string }) {
  return (
    <div className="page-header">
      <div>
        <h1>
          {title ?? me?.advertiser.name ?? 'My ads'}{' '}
          {!title && me?.advertiser.code && <span className="ref-code ref-code-lg" title="Your advertiser code">{me.advertiser.code}</span>}
        </h1>
        <p className="muted">
          {title ? me?.advertiser.name : 'Upload ads, follow their approval, and see where they play.'}
        </p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

function Thumb({ ad }: { ad: ClientAd }) {
  if (!ad.url) return <div className="thumb thumb-empty">{ad.type === 'video' ? <Play size={18} aria-hidden /> : <ImageIcon size={18} aria-hidden />}</div>;
  return ad.type === 'image' ? (
    <img className="thumb" src={ad.url} alt="" loading="lazy" />
  ) : (
    <div className="thumb thumb-video">
      <video src={`${ad.url}#t=0.5`} muted preload="metadata" playsInline />
      <span className="thumb-play" aria-hidden><Play size={16} fill="currentColor" /></span>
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
            <ConfirmButton className="btn btn-link text-bad push-left" danger title="Withdraw this ad?" confirmLabel="Withdraw"
              message={ad.reviewStatus === 'pending' ? 'It will be removed from the review queue.' : 'It will be removed from your list.'}
              onConfirm={async () => { await api.client.withdraw(ad.id); toast('Ad withdrawn'); onChanged(); }}>
              Withdraw
            </ConfirmButton>
          )}
          <button type="button" className="btn" onClick={onClose}>Close</button>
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
            Choose a photo or video
            <span className="muted small">MP4, JPG, PNG or WebP · up to 500 MB · landscape (16:9) looks best on TVs</span>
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
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Uploading…' : 'Send for approval'}</button>
        </div>
      </form>
    </Modal>
  );
}
