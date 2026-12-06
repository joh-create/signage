import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { Ad, ReviewStatus } from '../types';
import { SignupQueue } from './SignupQueue';
import { AdForm } from '../components/AdForm';
import { Badge } from '../components/StatusBadge';
import { Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { classNames, formatDateRange, formatDateTime, formatDuration, screensLabel } from '../utils';

/** Review queue for ads uploaded by clients in the advertiser portal. Nothing plays until approved. */
export function ApprovalsPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<ReviewStatus | 'signups'>('pending');
  const ads = useAsync(() => (tab === 'signups' ? Promise.resolve({ items: [] as Ad[] }) : api.ads({ review: tab })), [tab]);
  const signupCount = useAsync(() => api.signups('pending').then((r) => r.items.length), [tab]);
  const devices = useAsync(() => api.devices(), []);
  const groups = useAsync(() => api.groups(), []);
  const [editing, setEditing] = useState<Ad | null>(null);
  const [rejecting, setRejecting] = useState<Ad | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const deviceNames = useMemo(() => new Map((devices.data?.items ?? []).map((d) => [d.id, d.name])), [devices.data]);
  const groupNames = useMemo(() => new Map((groups.data?.items ?? []).map((g) => [g.id, g.name])), [groups.data]);
  const where = (ad: Ad) =>
    screensLabel(ad.run.targetAll, [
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

  const list = ads.data?.items ?? [];

  return (
    <>
      <PageHeader title="Approvals" subtitle="New advertiser registrations and ads uploaded by clients. Nothing plays until you approve it." />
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
        <Loading />
      ) : !list.length ? (
        <Empty>{tab === 'pending' ? 'Nothing to review. New client uploads appear here.' : 'No rejected ads.'}</Empty>
      ) : (
        <div className="approval-list">
          {list.map((ad) => (
            <section key={ad.id} className="card approval-card">
              <div className="approval-media">
                {ad.url && (ad.type === 'video'
                  ? <video src={ad.url} controls muted playsInline preload="metadata" />
                  : <img src={ad.url} alt="" />)}
              </div>
              <div className="approval-body">
                <div className="approval-title">
                  {ad.refCode && <span className="ref-code">{ad.refCode}</span>}
                  <strong>{ad.title}</strong>
                  {tab === 'rejected' && <Badge tone="bad">Rejected</Badge>}
                </div>
                <dl className="approval-facts">
                  <dt>Advertiser</dt>
                  <dd>{ad.advertiserId ? <Link to={`/advertisers/${ad.advertiserId}`}>{ad.advertiserName}</Link> : '—'}</dd>
                  <dt>Uploaded</dt>
                  <dd>{formatDateTime(ad.createdAt)}</dd>
                  <dt>Media</dt>
                  <dd>{ad.type === 'video' ? `Video · ${formatDuration(ad.durationMs)}` : `Photo · shows ${formatDuration(ad.defaultDurationMs)}`}{ad.width && ad.height ? ` · ${ad.width}×${ad.height}` : ''}</dd>
                  <dt>Requested screens</dt>
                  <dd>{where(ad)}</dd>
                  <dt>Requested dates</dt>
                  <dd>{formatDateRange(ad.run.startDate, ad.run.endDate) || 'Any time'}</dd>
                  {ad.clientNote && (<><dt>Client's note</dt><dd className="quote">{ad.clientNote}</dd></>)}
                  {ad.reviewNote && (<><dt>Rejection reason</dt><dd className="text-bad">{ad.reviewNote}</dd></>)}
                </dl>
                {canEdit && (
                  <div className="form-actions approval-actions">
                    <button className="btn" onClick={() => setEditing(ad)}>Adjust screens / schedule</button>
                    {tab === 'pending' && <button className="btn btn-link text-bad" onClick={() => setRejecting(ad)}>Reject</button>}
                    <button className="btn btn-primary" disabled={busyId === ad.id} onClick={() => approve(ad)}>
                      {busyId === ad.id ? 'Approving…' : tab === 'rejected' ? 'Approve anyway' : 'Approve'}
                    </button>
                  </div>
                )}
              </div>
            </section>
          ))}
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
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" disabled={busy || !reason.trim()}>{busy ? 'Rejecting…' : 'Reject'}</button>
        </div>
      </form>
    </Modal>
  );
}
