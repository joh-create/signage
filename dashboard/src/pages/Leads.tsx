import { useMemo, useState } from 'react';
import { Film, Image as ImageIcon } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { SubmissionDetail, SubmissionStatus, TeamUser } from '../types';
import { Badge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { ConfirmButton } from '../components/ConfirmButton';
import { Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { Modal } from '../components/Modal';
import { IdSelect } from '../components/Selects';
import { useToast } from '../components/Toast';
import { formatBytes, formatDateTime, formatDuration, timeAgo } from '../utils';

type StatusFilter = SubmissionStatus | 'open' | 'all';

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'new', label: 'New' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'approved', label: 'Approved' },
  { key: 'played', label: 'Played' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

const STATUS_TONE: Record<SubmissionStatus, 'ok' | 'bad' | 'warn' | 'info' | 'muted'> = {
  new: 'info', assigned: 'warn', approved: 'ok', played: 'muted', rejected: 'bad', expired: 'muted',
};

export function LeadsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState<StatusFilter>('open');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const canSeeTeam = user?.role === 'admin' || user?.role === 'manager';
  const team = useAsync<TeamUser[]>(async () => (canSeeTeam ? (await api.users()).items : []), [canSeeTeam]);

  const list = useAsync(
    () => api.submissions({ status: filter === 'all' ? undefined : filter, q: q.trim() || undefined }),
    [filter, q],
    20000,
  );
  const items = list.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="ADVERTISING"
        title={<>Incoming <em>leads</em></>}
        subtitle="Businesses that scanned a screen's QR code and sent a trial ad. Approve to play it once on that screen."
      />

      <div className="segmented">
        {FILTERS.map((f) => (
          <button key={f.key} className={filter === f.key ? 'active' : ''} onClick={() => setFilter(f.key)}>{f.label}</button>
        ))}
      </div>

      <div className="toolbar">
        <input className="input" placeholder="Search name, company or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted small">{items.length} lead{items.length === 1 ? '' : 's'}</span>
      </div>

      <ErrorBox error={list.error} onRetry={list.reload} />

      {list.loading && !list.data ? (
        <Loading />
      ) : !items.length ? (
        <Empty>No leads{filter === 'open' ? ' in the pipeline' : ''} yet. Each screen shows a QR code businesses can scan to advertise.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead>
              <tr>
                <th>Business</th><th>Contact</th><th>Screen</th><th>Ad</th><th>Status</th><th>Owner</th><th>When</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="row-click" onClick={() => setOpenId(s.id)}>
                  <td data-label="Business">
                    <div className="strong">{s.companyName || '—'}</div>
                    <div className="muted small">{s.businessType || ''}</div>
                  </td>
                  <td data-label="Contact">
                    <div>{s.contactName}</div>
                    <div className="muted small">{s.phone}</div>
                  </td>
                  <td data-label="Screen">
                    <div>{s.deviceName || '—'}</div>
                    <div className="muted small">{s.venueName || ''}</div>
                  </td>
                  <td data-label="Ad"><span className="badge badge-muted">{s.creativeType === 'video' ? <><Film size={13} aria-hidden /> Video</> : <><ImageIcon size={13} aria-hidden /> Image</>}</span></td>
                  <td data-label="Status"><Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge></td>
                  <td data-label="Owner" className="small">{s.assignedName || <span className="muted">Unassigned</span>}</td>
                  <td data-label="When" className="nowrap small muted">{timeAgo(s.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openId != null && (
        <LeadModal
          id={openId}
          team={team.data ?? []}
          canSeeTeam={canSeeTeam}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            void list.reload();
          }}
          toast={toast}
        />
      )}
    </>
  );
}

function LeadModal({
  id, team, canSeeTeam, onClose, onChanged, toast,
}: {
  id: number;
  team: TeamUser[];
  canSeeTeam: boolean;
  onClose: () => void;
  onChanged: () => void;
  toast: (m: string, t?: 'ok' | 'error' | 'info') => void;
}) {
  const { user } = useAuth();
  const { data, error, loading, reload, setData } = useAsync<SubmissionDetail>(() => api.submission(id), [id]);
  const { busy, run } = useAction();
  const [note, setNote] = useState('');

  const assignable = useMemo(() => team.filter((u) => u.isActive && u.role !== 'viewer').map((u) => ({ id: u.id, name: `${u.name} (${u.role})` })), [team]);
  const canAct = user?.role !== 'viewer';
  const s = data;
  const isOpen = s && (s.status === 'new' || s.status === 'assigned');

  const refresh = async () => {
    await reload();
    onChanged();
  };

  const assign = async (assignedTo: number | null) => {
    const r = await run(() => api.updateSubmission(id, { assignedTo }));
    if (r) {
      setData(data ? { ...data, assignedTo: r.assignedTo, assignedName: r.assignedName, status: r.status } : data);
      toast('Lead reassigned');
      await refresh();
    }
  };

  const addNote = async () => {
    if (!note.trim()) return;
    const r = await run(() => api.updateSubmission(id, { note: note.trim() }));
    if (r) {
      setNote('');
      toast('Note added');
      await reload();
    }
  };

  return (
    <Modal
      title={s?.companyName || s?.contactName || 'Lead'}
      wide
      onClose={() => !busy && onClose()}
      footer={
        canAct && isOpen ? (
          <>
            <ConfirmButton
              danger
              variant="danger"
              className="push-left"
              title="Reject this lead?"
              message="The uploaded ad is deleted and the lead is marked rejected. The business is not charged or notified."
              confirmLabel="Reject"
              onConfirm={async () => {
                await api.rejectSubmission(id);
                toast('Lead rejected');
                await refresh();
                onClose();
              }}
            >
              Reject
            </ConfirmButton>
            <ConfirmButton
              variant="primary"
              title="Approve and play once?"
              message={`The ad plays one time on ${s?.deviceName || 'the screen'}, then stops automatically.`}
              confirmLabel="Approve & schedule"
              onConfirm={async () => {
                await api.approveSubmission(id);
                toast(`Approved — plays once on ${s?.deviceName || 'the screen'}`);
                await refresh();
                onClose();
              }}
            >
              Approve · play once
            </ConfirmButton>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>Close</Button>
        )
      }
    >
      {loading && !s ? (
        <Loading />
      ) : !s ? (
        <ErrorBox error={error ?? 'Not found'} onRetry={reload} />
      ) : (
        <div className="lead-detail">
          <div className="lead-creative">
            {s.creativeUrl ? (
              s.creativeType === 'video' ? (
                <video src={s.creativeUrl} controls playsInline className="preview-media-el" />
              ) : (
                <img src={s.creativeUrl} alt="Submitted ad" className="preview-media-el" />
              )
            ) : (
              <div className="empty">Creative unavailable{s.status === 'rejected' ? ' (deleted on rejection)' : ''}</div>
            )}
            <div className="muted small mt">
              {s.creativeType === 'video' ? 'Video' : 'Image'} · {formatBytes(s.sizeBytes)}
              {s.durationMs ? ` · ${formatDuration(s.durationMs)}` : ''} · {s.mimeType}
            </div>
          </div>

          <div className="lead-side">
            <div className="lead-status-row">
              <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>
              {s.adId && <span className="muted small">Ad #{s.adId}</span>}
            </div>

            <dl className="kv">
              <dt>Business</dt><dd>{s.companyName || '—'}</dd>
              <dt>Type</dt><dd>{s.businessType || '—'}</dd>
              <dt>Contact</dt><dd>{s.contactName}</dd>
              <dt>Phone</dt><dd><a href={`tel:${s.phone}`}>{s.phone}</a></dd>
              <dt>Email</dt><dd>{s.email ? <a href={`mailto:${s.email}`}>{s.email}</a> : '—'}</dd>
              <dt>Screen</dt><dd>{s.deviceName || '—'}{s.venueName ? ` · ${s.venueName}` : ''}</dd>
              <dt>Received</dt><dd>{formatDateTime(s.createdAt)}</dd>
            </dl>

            {canAct && canSeeTeam && (
              <Field label="Assigned to">
                <IdSelect
                  options={assignable}
                  value={s.assignedTo}
                  emptyLabel="— Unassigned —"
                  onChange={(v) => void assign(v)}
                />
              </Field>
            )}
            {canAct && !canSeeTeam && s.assignedName && <p className="muted small">Assigned to {s.assignedName}</p>}

            <h3 className="subhead">Activity</h3>
            <ul className="timeline">
              {s.events.map((e) => (
                <li key={e.id}>
                  <span className="timeline-type">{e.type}</span>
                  {e.detail ? <span> — {e.detail}</span> : null}
                  <div className="muted small">{e.userName ? `${e.userName} · ` : ''}{formatDateTime(e.createdAt)}</div>
                </li>
              ))}
              {!s.events.length && <li className="muted small">No activity yet.</li>}
            </ul>

            {canAct && (
              <div className="note-add">
                <textarea
                  className="input"
                  rows={2}
                  placeholder="Add a note…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button size="sm" variant="secondary" loading={busy} disabled={!note.trim()} onClick={() => void addNote()}>Add note</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
