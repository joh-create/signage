import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { ReviewStatus, Signup } from '../types';
import { Badge } from '../components/StatusBadge';
import { Empty, ErrorBox, Field, Loading } from '../components/common';
import { IdSelect } from '../components/Selects';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { classNames, formatDateTime } from '../utils';

/** Advertisers who registered on the public site, waiting for staff to approve their account. */
export function SignupQueue({ onChange }: { onChange: () => void }) {
  const { canEdit } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const list = useAsync(() => api.signups(status), [status]);
  const [approving, setApproving] = useState<Signup | null>(null);
  const [rejecting, setRejecting] = useState<Signup | null>(null);
  const items = list.data?.items ?? [];

  const done = async (msg: string) => {
    setApproving(null);
    setRejecting(null);
    toast(msg);
    await list.reload();
    onChange();
  };

  return (
    <>
      <div className="link-row small signup-filter">
        {(['pending', 'approved', 'rejected'] as const).map((s) => (
          <button key={s} className={classNames('link', status === s && 'strong')} onClick={() => setStatus(s)}>
            {s === 'pending' ? 'Waiting' : s === 'approved' ? 'Approved' : 'Rejected'}
          </button>
        ))}
      </div>
      <ErrorBox error={list.error} onRetry={list.reload} />
      {list.loading && !list.data ? (
        <Loading />
      ) : !items.length ? (
        <Empty>{status === 'pending' ? 'No new registrations. Advertisers can register from the home page.' : 'Nothing here yet.'}</Empty>
      ) : (
        <div className="approval-list">
          {items.map((s) => (
            <section key={s.id} className="card signup-card">
              <div className="approval-title">
                <strong>{s.companyName}</strong>
                {s.status === 'approved' && <Badge tone="ok">Approved</Badge>}
                {s.status === 'rejected' && <Badge tone="bad">Rejected</Badge>}
                <span className="muted small push-left-auto">Registered {formatDateTime(s.createdAt)}</span>
              </div>
              <dl className="approval-facts">
                <dt>Contact</dt><dd>{s.contactName}</dd>
                <dt>Phone</dt><dd><a href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a></dd>
                <dt>Email</dt><dd><a href={`mailto:${s.email}`}>{s.email}</a></dd>
                {s.city && (<><dt>City</dt><dd>{s.city}</dd></>)}
                {s.businessType && (<><dt>Business</dt><dd>{s.businessType}</dd></>)}
                {s.message && (<><dt>Wants to advertise</dt><dd className="quote">{s.message}</dd></>)}
                {s.advertiserId && (<><dt>Advertiser</dt><dd><Link to={`/advertisers/${s.advertiserId}`}>{s.advertiserName}</Link></dd></>)}
                {s.reviewNote && (<><dt>Note</dt><dd>{s.reviewNote}</dd></>)}
              </dl>
              {canEdit && s.status === 'pending' && (
                <div className="form-actions approval-actions">
                  <button className="btn btn-link text-bad" onClick={() => setRejecting(s)}>Reject</button>
                  <button className="btn btn-primary" onClick={() => setApproving(s)}>Approve…</button>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {approving && <ApproveModal signup={approving} onClose={() => setApproving(null)} onDone={() => done(`${approving.companyName} approved — they can sign in now`)} />}
      {rejecting && <RejectModal signup={rejecting} onClose={() => setRejecting(null)} onDone={() => done('Registration rejected')} />}
    </>
  );
}

function ApproveModal({ signup, onClose, onDone }: { signup: Signup; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const advertisers = useAsync(() => api.advertisers(), []);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [advertiserId, setAdvertiserId] = useState<number | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'existing' && !advertiserId) return;
    const r = await run(() => api.approveSignup(signup.id, mode === 'existing' ? advertiserId : null));
    if (r) onDone();
  };

  return (
    <Modal title={`Approve ${signup.companyName}?`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <p className="muted small">
          {signup.contactName} will be able to sign in with <strong>{signup.email}</strong> and the password they chose, upload ads for
          approval and see their plays.
        </p>
        <div className="segmented">
          <button type="button" className={classNames(mode === 'new' && 'active')} onClick={() => setMode('new')}>New advertiser</button>
          <button type="button" className={classNames(mode === 'existing' && 'active')} onClick={() => setMode('existing')}>Existing advertiser</button>
        </div>
        {mode === 'new' ? (
          <p className="small">Creates the advertiser <strong>{signup.companyName}</strong> with their contact details and an ad reference code.</p>
        ) : (
          <Field label="Link to advertiser" hint="Use this if they already advertise with you.">
            <IdSelect options={advertisers.data?.items ?? []} value={advertiserId} onChange={setAdvertiserId} emptyLabel="— Choose advertiser —" />
          </Field>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || (mode === 'existing' && !advertiserId)}>{busy ? 'Approving…' : 'Approve'}</button>
        </div>
      </form>
    </Modal>
  );
}

function RejectModal({ signup, onClose, onDone }: { signup: Signup; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.rejectSignup(signup.id, reason.trim() || undefined));
    if (r) onDone();
  };
  return (
    <Modal title={`Reject ${signup.companyName}?`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Internal note" hint="Optional, for your team. If they try to sign in they see “not approved, please contact us”.">
          <textarea className="input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" disabled={busy}>{busy ? 'Rejecting…' : 'Reject'}</button>
        </div>
      </form>
    </Modal>
  );
}
