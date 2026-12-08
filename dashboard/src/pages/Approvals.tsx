import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardCheck, Film, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { Ad, ReviewStatus } from '../types';
import { SignupQueue } from './SignupQueue';
import { AdForm } from '../components/AdForm';
import { Badge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { Empty, ErrorBox, Field, PageHeader } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { classNames, formatDateRange, formatDateTime, formatDuration, screensLabel } from '../utils';

/** Review queue for ads uploaded by clients in the advertiser portal. Split view with A/R shortcuts. */
export function ApprovalsPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<ReviewStatus | 'signups'>('pending');
  const ads = useAsync(() => (tab === 'signups' ? Promise.resolve({ items: [] as Ad[] }) : api.ads({ review: tab })), [tab]);
  const signupCount = useAsync(() => api.signups('pending').then((r) => r.items.length), [tab]);
  const devices = useAsync(() => api.devices(), []);
  const groups = useAsync(() => api.groups(), []);
  const venues = useAsync(() => api.venues(), []);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Ad | null>(null);
  const [rejecting, setRejecting] = useState<Ad | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const list = ads.data?.items ?? [];
  const selected = useMemo(
    () => list.find((a) => a.id === selectedId) ?? list[0] ?? null,
    [list, selectedId],
  );

  const deviceNames = useMemo(() => new Map((devices.data?.items ?? []).map((d) => [d.id, d.name])), [devices.data]);
  const venueNames = useMemo(() => new Map((venues.data?.items ?? []).map((v) => [v.id, v.name])), [venues.data]);
  const groupNames = useMemo(() => new Map((groups.data?.items ?? []).map((g) => [g.id, g.name])), [groups.data]);
  const where = (ad: Ad) =>
    screensLabel(ad.run.targetAll, [
      ...(ad.run.venueIds ?? []).map((id) => `${venueNames.get(id) ?? `Venue #${id}`} (venue)`),
      ...ad.run.groupIds.map((id) => `${groupNames.get(id) ?? `Group #${id}`} (group)`),
      ...ad.run.deviceIds.map((id) => deviceNames.get(id) ?? `Screen #${id}`),
    ], 6);

  const approve = async (ad: Ad) => {
    setBusyId(ad.id);
    try {
      await api.approveAd(ad.id);
      toast(`Approved ${ad.refCode ?? ad.title} — screens update within ~30 s`);
      await ads.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not approve', 'error');
    } finally {
      setBusyId(null);
    }
  };

  // Keyboard shortcuts: A = Approve selected, R = Reject selected (pending only)
  useEffect(() => {
    if (!canEdit || !selected || tab === 'signups' || editing || rejecting) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'a' && busyId === null) {
        e.preventDefault();
        void approve(selected);
      } else if (e.key.toLowerCase() === 'r' && tab === 'pending') {
        e.preventDefault();
        setRejecting(selected);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit, selected, tab, editing, rejecting, busyId]);

  return (
    <>
      <PageHeader
        eyebrow="ADVERTISING"
        title={<>Review <em>approvals</em></>}
        subtitle="New advertiser registrations and ads uploaded by clients. Nothing plays until approved."
      />
      <div className="segmented">
        <button type="button" className={classNames(tab === 'pending' && 'active')} onClick={() => setTab('pending')}>Ads waiting</button>
        <button type="button" className={classNames(tab === 'rejected' && 'active')} onClick={() => setTab('rejected')}>Rejected ads</button>
        <button type="button" className={classNames(tab === 'signups' && 'active')} onClick={() => setTab('signups')}>
          New clients{signupCount.data ? ` (${signupCount.data})` : ''}
        </button>
      </div>

      {tab === 'signups' ? (
        <SignupQueue onChange={() => void signupCount.reload()} />
      ) : (
        <>
          <ErrorBox error={ads.error} onRetry={ads.reload} />
          {ads.loading && !ads.data ? (
            <div className="approvals-split">
              <div className="card"><div className="skeleton" style={{ height: 280 }} aria-hidden /></div>
              <div className="card"><div className="skeleton" style={{ height: 380 }} aria-hidden /></div>
            </div>
          ) : !list.length ? (
            <Empty icon={ClipboardCheck} title={tab === 'pending' ? 'Review queue is empty' : 'No rejected ads'}>
              {tab === 'pending' ? 'New client uploads appear here for review.' : 'Rejected ads are kept here for reference.'}
            </Empty>
          ) : (
            <div className="approvals-split">
              {/* Left list */}
              <div className="approvals-list-pane" role="listbox" aria-label="Ads awaiting review">
                {list.map((ad) => {
                  const isSel = selected?.id === ad.id;
                  return (
                    <button
                      key={ad.id}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      className={`approval-list-item ${isSel ? 'is-selected' : ''}`}
                      onClick={() => setSelectedId(ad.id)}
                    >
                      <div className="approval-list-thumb">
                        {ad.url ? (
                          ad.type === 'video' ? <video src={`${ad.url}#t=0.5`} muted preload="metadata" playsInline /> : <img src={ad.url} alt="" />
                        ) : <Film size={16} aria-hidden />}
                      </div>
                      <div className="min0 grow">
                        <div className="strong ellipsis">{ad.title}</div>
                        <div className="muted small ellipsis">{ad.advertiserName ?? 'Advertiser'}</div>
                        <div className="approval-list-meta">
                          {ad.refCode && <span className="ref-code">{ad.refCode}</span>}
                          <span className="mono muted">{formatDateTime(ad.createdAt)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right big preview & actions */}
              {selected && (
                <section className="card approval-preview-pane">
                  <div className="approval-media">
                    {selected.url && (selected.type === 'video'
                      ? <video key={selected.id} src={selected.url} controls muted playsInline preload="metadata" />
                      : <img src={selected.url} alt="" />)}
                  </div>
                  <div className="approval-body">
                    <div className="approval-title">
                      {selected.refCode && <span className="ref-code">{selected.refCode}</span>}
                      <h2>{selected.title}</h2>
                      {tab === 'rejected' && <Badge tone="bad">Rejected</Badge>}
                    </div>
                    <dl className="approval-facts">
                      <dt>Advertiser</dt>
                      <dd>{selected.advertiserId ? <Link to={`/advertisers/${selected.advertiserId}`}>{selected.advertiserName}</Link> : '—'}</dd>
                      <dt>Uploaded</dt>
                      <dd>{formatDateTime(selected.createdAt)}</dd>
                      <dt>Media</dt>
                      <dd>{selected.type === 'video' ? `Video · ${formatDuration(selected.durationMs)}` : `Photo · shows ${formatDuration(selected.defaultDurationMs)}`}{selected.width && selected.height ? ` · ${selected.width}×${selected.height}` : ''}</dd>
                      <dt>Requested screens</dt>
                      <dd>{where(selected)}</dd>
                      <dt>Requested dates</dt>
                      <dd>{formatDateRange(selected.run.startDate, selected.run.endDate) || 'Any time'}</dd>
                      {selected.clientNote && (<><dt>Client's note</dt><dd className="quote">{selected.clientNote}</dd></>)}
                      {selected.reviewNote && (<><dt>Rejection reason</dt><dd className="text-bad">{selected.reviewNote}</dd></>)}
                    </dl>
                    {canEdit && (
                      <div className="form-actions approval-actions">
                        <Button variant="secondary" onClick={() => setEditing(selected)}>
                          <SlidersHorizontal size={15} aria-hidden /> Adjust screens / schedule
                        </Button>
                        {tab === 'pending' && (
                          <Button variant="danger-ghost" onClick={() => setRejecting(selected)}>
                            <X size={15} aria-hidden /> Reject <kbd className="kbd-hint">R</kbd>
                          </Button>
                        )}
                        <Button variant="primary" loading={busyId === selected.id} onClick={() => approve(selected)}>
                          <Check size={15} aria-hidden />
                          <span>{tab === 'rejected' ? 'Approve anyway' : 'Approve'}</span>
                          <kbd className="kbd-hint kbd-hint-light">A</kbd>
                        </Button>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {editing && (
        <AdForm ad={editing} onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await ads.reload(); }} />
      )}
      {rejecting && (
        <RejectModal ad={rejecting} onClose={() => setRejecting(null)}
          onDone={async () => { setRejecting(null); toast('Rejected — the client can see your reason'); await ads.reload(); }} />
      )}
    </>
  );
}

function RejectModal({ ad, onClose, onDone }: { ad: Ad; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.rejectAd(ad.id, reason.trim()));
    if (r) onDone();
  };
  return (
    <Modal title={`Reject ${ad.refCode ?? ad.title}?`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Reason for the client" hint="Shown to the client in their portal, so they can fix it and upload again.">
          <textarea className="input" rows={4} required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus
            placeholder="e.g. Text is too small to read on the TV; please use a larger font." />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={!reason.trim()}>
            <span>Reject</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
