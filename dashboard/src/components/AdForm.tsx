import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DatePicker } from './DatePicker';
import { Minus, Plus, UploadCloud } from 'lucide-react';
import { api, errorMessage, uploadToUrl } from '../api';
import { useAsync } from '../hooks';
import { ACCEPTED_TYPES, probeMedia, titleFromFilename, validateFile } from '../media';
import type { Ad, AdRun } from '../types';
import { ALL_DAYS, DAY_LABELS, DEFAULT_RUN, classNames, formatBytes, runSummary } from '../utils';
import { Button } from './Button';
import { ConfirmButton } from './ConfirmButton';
import { Field } from './common';
import { IdSelect } from './Selects';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface Props {
  /** Edit this ad; omit to add a new ad for `advertiserId`. */
  ad?: Ad;
  advertiserId?: number;
  /** Show an advertiser picker (for ads that don't belong to one yet). */
  chooseAdvertiser?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const isAlways = (r: AdRun) => !r.startDate && !r.endDate && r.days.length === 7 && !r.startTime && !r.endTime;

/** One form to add or edit an ad: media, title, where, when, how often, playing/paused. */
export function AdForm({ ad, advertiserId, chooseAdvertiser, onClose, onSaved }: Props) {
  const toast = useToast();
  const groups = useAsync(() => api.groups(), []);
  const venues = useAsync(() => api.venues(), []);
  const devices = useAsync(() => api.devices(), []);
  const advertisers = useAsync(() => (chooseAdvertiser ? api.advertisers() : Promise.resolve({ items: [] })), [chooseAdvertiser]);
  const [ownerId, setOwnerId] = useState<number | null>(ad?.advertiserId ?? advertiserId ?? null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [title, setTitle] = useState(ad?.title ?? '');
  const [seconds, setSeconds] = useState(String(Math.round((ad?.defaultDurationMs ?? 10000) / 1000)));
  const [run, setRun] = useState<AdRun>(() => ({ ...DEFAULT_RUN, ...ad?.run }));
  const [custom, setCustom] = useState(() => !isAlways({ ...DEFAULT_RUN, ...ad?.run }));
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // If the upload succeeded but saving failed, retry only the save.
  const uploaded = useRef<{ adId: number; info: Awaited<ReturnType<typeof probeMedia>> } | null>(null);

  const set = (p: Partial<AdRun>) => setRun((r) => ({ ...r, ...p }));
  const screens = useMemo(() => (devices.data?.items ?? []).filter((d) => d.status !== 'pending'), [devices.data]);
  const groupList = groups.data?.items ?? [];
  const venueList = venues.data?.items ?? [];
  const isImage = ad ? ad.type === 'image' : !!file?.type.startsWith('image/');
  const hasHours = run.startTime != null && run.endTime != null;

  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);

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

  const toggle = (key: 'groupIds' | 'deviceIds' | 'venueIds', id: number) =>
    set({ [key]: (run[key] ?? []).includes(id) ? (run[key] ?? []).filter((x) => x !== id) : [...(run[key] ?? []), id] });
  const toggleDay = (d: number) =>
    set({ days: run.days.includes(d) ? run.days.filter((x) => x !== d) : [...run.days, d].sort((a, b) => a - b) });

  /** Run as it will be saved ("Always" resets the custom timing). */
  const finalRun: AdRun = {
    ...run,
    ...(custom ? {} : { startDate: null, endDate: null, days: ALL_DAYS, startTime: null, endTime: null }),
    groupIds: run.targetAll ? [] : run.groupIds,
    venueIds: run.targetAll ? [] : run.venueIds ?? [],
    deviceIds: run.targetAll ? [] : run.deviceIds,
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ad && !file) return setError('Choose a photo or video.');
    if (!title.trim()) return setError('Give the ad a title.');
    if (!finalRun.targetAll && !finalRun.groupIds.length && !finalRun.deviceIds.length && !finalRun.venueIds.length) return setError('Pick at least one venue, group or screen, or choose “All screens”.');
    if (!finalRun.days.length) return setError('Pick at least one day.');
    if (finalRun.startDate && finalRun.endDate && finalRun.startDate > finalRun.endDate) return setError('The end date is before the start date.');

    const settings = {
      title: title.trim(),
      advertiserId: chooseAdvertiser || !ad ? ownerId : undefined,
      defaultDurationMs: isImage ? Math.min(3600, Math.max(1, Number(seconds) || 10)) * 1000 : undefined,
      run: finalRun,
    };
    setBusy(true);
    setError(null);
    try {
      if (ad) {
        await api.updateAd(ad.id, settings);
      } else if (file) {
        if (!uploaded.current) {
          const info = await probeMedia(file);
          const target = await api.adUploadUrl({ filename: file.name, mimeType: file.type, sizeBytes: file.size, title: settings.title, advertiserId: ownerId });
          setProgress(0);
          await uploadToUrl(target, file, setProgress);
          uploaded.current = { adId: target.adId, info };
        }
        setProgress(1);
        await api.completeAd(uploaded.current.adId, { ...uploaded.current.info, ...settings });
      }
      toast(finalRun.active ? 'Saved — screens update within ~30 s' : 'Saved (paused)');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const previewSrc = ad?.url ?? fileUrl;
  const previewIsVideo = ad ? ad.type === 'video' : !!file?.type.startsWith('video/');

  return (
    <Modal title={ad ? ad.title : 'Add ad'} onClose={busy ? () => {} : onClose} wide>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        {ad && ad.reviewStatus !== 'approved' && (
          <div className="alert alert-warn">
            {ad.reviewStatus === 'pending'
              ? 'Uploaded by the client and waiting for approval. It won’t play until you approve it on the Approvals page; you can adjust screens and schedule here first.'
              : `Rejected: ${ad.reviewNote ?? ''} It won’t play unless you approve it on the Approvals page.`}
          </div>
        )}
        {ad && (
          <div className="small muted">
            Ad reference:{' '}
            {ad.refCode ? <span className="ref-code" title="Locked company reference for this ad">{ad.refCode}</span> : 'assigned once the ad has an advertiser'}
          </div>
        )}

        {/* Media */}
        {previewSrc ? (
          <div className="preview-media">
            {previewIsVideo ? <video src={previewSrc} controls muted playsInline /> : <img src={previewSrc} alt="" />}
          </div>
        ) : (
          <button type="button" className="drop-zone" onClick={() => fileInput.current?.click()}>
            <span className="drop-icon" aria-hidden><UploadCloud size={22} /></span>
            Choose a photo or video
            <span className="muted small">MP4, JPG, PNG or WebP · up to 500 MB</span>
          </button>
        )}
        {!ad && (
          <>
            <input ref={fileInput} type="file" accept={ACCEPTED_TYPES.join(',')} hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            {file && (
              <div className="small muted">
                {file.name} ({formatBytes(file.size)}) ·{' '}
                <button type="button" className="link" disabled={busy} onClick={() => fileInput.current?.click()}>Change file</button>
              </div>
            )}
          </>
        )}

        {chooseAdvertiser && (
          <Field label="Advertiser">
            <IdSelect options={advertisers.data?.items ?? []} value={ownerId} onChange={setOwnerId} emptyLabel="— Choose advertiser —" />
          </Field>
        )}

        <div className="form-row">
          <Field label="Title"><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          {isImage && (
            <Field label="Show photo for (seconds)">
              <input className="input" type="number" min={1} max={3600} value={seconds} onChange={(e) => setSeconds(e.target.value)} />
            </Field>
          )}
        </div>

        {/* Where */}
        <fieldset className="fieldset">
          <legend>Where</legend>
          <div className="segmented">
            <button type="button" className={classNames(run.targetAll && 'active')} onClick={() => set({ targetAll: true })}>All screens</button>
            <button type="button" className={classNames(!run.targetAll && 'active')} onClick={() => set({ targetAll: false })}>Choose screens</button>
          </div>
          {!run.targetAll && (
            <div className="pick-grid">
              {!groupList.length && !screens.length && !venueList.length && <div className="muted small">No screens paired yet.</div>}
              {venueList.map((v) => (
                <label key={`v${v.id}`} className="checkbox">
                  <input type="checkbox" checked={(run.venueIds ?? []).includes(v.id)} onChange={() => toggle('venueIds', v.id)} />
                  <span><strong>{v.name}</strong> <span className="muted small">· venue, {v.deviceCount} screen{v.deviceCount === 1 ? '' : 's'} (incl. ones added later)</span></span>
                </label>
              ))}
              {groupList.map((g) => (
                <label key={`g${g.id}`} className="checkbox">
                  <input type="checkbox" checked={run.groupIds.includes(g.id)} onChange={() => toggle('groupIds', g.id)} />
                  <span><strong>{g.name}</strong> <span className="muted small">· group of {g.deviceCount}</span></span>
                </label>
              ))}
              {screens.map((d) => (
                <label key={`d${d.id}`} className="checkbox">
                  <input type="checkbox" checked={run.deviceIds.includes(d.id)} onChange={() => toggle('deviceIds', d.id)} />
                  <span>{d.name} {d.venueName && <span className="muted small">· {d.venueName}</span>}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {/* When */}
        <fieldset className="fieldset">
          <legend>When</legend>
          <div className="segmented">
            <button type="button" className={classNames(!custom && 'active')} onClick={() => setCustom(false)}>Always</button>
            <button type="button" className={classNames(custom && 'active')} onClick={() => setCustom(true)}>Custom</button>
          </div>
          {custom && (
            <>
              <div className="form-row">
                <Field label="From date" hint="Optional">
                  <DatePicker value={run.startDate ?? ''} max={run.endDate ?? undefined} placeholder="Any start" onChange={(v) => set({ startDate: v || null })} />
                </Field>
                <Field label="To date" hint="Optional">
                  <DatePicker value={run.endDate ?? ''} min={run.startDate ?? undefined} placeholder="No end" onChange={(v) => set({ endDate: v || null })} />
                </Field>
              </div>
              <div className="day-picker">
                {ALL_DAYS.map((d) => (
                  <button key={d} type="button" className={classNames(run.days.includes(d) && 'active')} onClick={() => toggleDay(d)}>
                    {DAY_LABELS[d - 1]}
                  </button>
                ))}
              </div>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={hasHours}
                  onChange={(e) => set(e.target.checked ? { startTime: '06:00', endTime: '10:00' } : { startTime: null, endTime: null })}
                />
                Only between certain hours
              </label>
              {hasHours && (
                <div className="form-row">
                  <Field label="From"><input className="input" type="time" required value={run.startTime ?? ''} onChange={(e) => set({ startTime: e.target.value || null })} /></Field>
                  <Field label="To" hint={run.startTime && run.endTime && run.endTime < run.startTime ? 'Crosses midnight' : undefined}>
                    <input className="input" type="time" required value={run.endTime ?? ''} onChange={(e) => set({ endTime: e.target.value || null })} />
                  </Field>
                </div>
              )}
            </>
          )}
        </fieldset>

        {/* How often */}
        <fieldset className="fieldset">
          <legend>How often</legend>
          <div className="form-row">
            <Field label="Plays per loop" hint="How many times it shows in each loop, spread evenly">
              <div className="stepper">
                <Button variant="secondary" disabled={run.playsPerLoop <= 1} onClick={() => set({ playsPerLoop: run.playsPerLoop - 1 })} aria-label="Fewer plays per loop"><Minus size={16} /></Button>
                <span className="stepper-value">{run.playsPerLoop}×</span>
                <Button variant="secondary" disabled={run.playsPerLoop >= 10} onClick={() => set({ playsPerLoop: run.playsPerLoop + 1 })} aria-label="More plays per loop"><Plus size={16} /></Button>
              </div>
            </Field>
            <Field label={`Priority: ${run.priority}`} hint="1–10 · higher plays earlier in the loop">
              <input type="range" min={1} max={10} step={1} value={run.priority} onChange={(e) => set({ priority: Number(e.target.value) })} />
            </Field>
          </div>
        </fieldset>

        <label className="switch-row">
          <input type="checkbox" className="switch" checked={run.active} onChange={(e) => set({ active: e.target.checked })} />
          <span className="strong">{run.active ? 'Playing' : 'Paused'}</span>
        </label>

        <div className="run-summary">{runSummary(finalRun)}</div>

        {progress != null && busy && (
          <div>
            <div className="small muted">{progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : 'Saving…'}</div>
            <div className="progress"><div className="progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          </div>
        )}

        <div className="form-actions">
          {ad && (
            <ConfirmButton
              variant="ghost"
              className="text-bad push-left"
              danger
              title="Remove this ad?"
              message="It stops playing on all screens. Its play history stays in reports."
              confirmLabel="Remove"
              onConfirm={async () => {
                await api.deleteAd(ad.id);
                toast('Ad removed');
                onSaved();
              }}
            >
              Remove ad
            </ConfirmButton>
          )}
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{ad ? 'Save' : 'Add ad'}</Button>
        </div>
      </form>
    </Modal>
  );
}
