import { useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import { useLookups, type Lookups } from '../lookups';
import type { CommandType } from '../types';
import { Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { DeviceStatusBadge } from '../components/StatusBadge';
import { IdSelect } from '../components/Selects';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { formatMb, timeAgo } from '../utils';

export const COMMAND_LABELS: Record<CommandType, string> = {
  refresh_playlist: 'Refresh content',
  restart_app: 'Restart app',
  reboot: 'Reboot device',
  clear_cache: 'Clear cache',
  screenshot: 'Capture screenshot',
  update_app: 'Update app (latest)',
  set_server_url: 'Move to server',
};

export function ScreensPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const { lookups } = useLookups();
  const [venueId, setVenueId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [pairOpen, setPairOpen] = useState(false);
  const [bulkType, setBulkType] = useState<CommandType | ''>('');
  const bulk = useAction();

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, loading, reload } = useAsync(
    () => api.devices({ venueId: venueId ?? '', groupId: groupId ?? '', status, q }),
    [venueId, groupId, status, q],
    15000,
  );
  const devices = data?.items ?? [];
  const allSelected = devices.length > 0 && devices.every((d) => selected.includes(d.id));

  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleAll = () => setSelected(allSelected ? [] : devices.map((d) => d.id));

  const sendBulk = async () => {
    if (!bulkType || !selected.length) return;
    if ((bulkType === 'reboot' || bulkType === 'clear_cache') && !confirm(`${COMMAND_LABELS[bulkType]} on ${selected.length} screen(s)?`)) return;
    const r = await bulk.run(() => api.bulkCommand(selected, bulkType));
    if (r) {
      toast(`${COMMAND_LABELS[bulkType]} queued for ${r.items.length} screen(s)`);
      setBulkType('');
      setSelected([]);
    }
  };

  return (
    <>
      <PageHeader
        title="Screens"
        subtitle="Live status refreshes every 15 seconds."
        actions={canEdit && <button className="btn btn-primary" onClick={() => setPairOpen(true)}><Plus size={16} aria-hidden /> Pair screen</button>}
      />

      <div className="toolbar">
        <input className="input" placeholder="Search name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <IdSelect options={lookups.venues} value={venueId} onChange={setVenueId} emptyLabel="All venues" />
        <IdSelect options={lookups.groups} value={groupId} onChange={setGroupId} emptyLabel="All groups" />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
          <option value="pending">Pending</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {canEdit && selected.length > 0 && (
        <div className="bulk-bar">
          <span>{selected.length} selected</span>
          <select className="input" value={bulkType} onChange={(e) => setBulkType(e.target.value as CommandType | '')}>
            <option value="">Choose command…</option>
            {(Object.keys(COMMAND_LABELS) as CommandType[]).map((t) => (
              <option key={t} value={t}>{COMMAND_LABELS[t]}</option>
            ))}
          </select>
          <button className="btn btn-primary" disabled={!bulkType || bulk.busy} onClick={sendBulk}>Send</button>
          <button className="btn" onClick={() => setSelected([])}>Clear</button>
          {bulk.error && <span className="text-bad">{bulk.error}</span>}
        </div>
      )}

      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? (
        <Loading />
      ) : !devices.length ? (
        <Empty>No screens match these filters.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead>
              <tr>
                {canEdit && <th className="col-check"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all" /></th>}
                <th>Screen</th>
                <th>Status</th>
                <th>Venue / Group</th>
                <th>Now playing</th>
                <th>Last seen</th>
                <th>Storage free</th>
                <th>App</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id}>
                  {canEdit && (
                    <td className="col-check">
                      <input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggle(d.id)} aria-label={`Select ${d.name}`} />
                    </td>
                  )}
                  <td data-label="Screen"><Link className="strong" to={`/screens/${d.id}`}>{d.name || `Device #${d.id}`}</Link></td>
                  <td data-label="Status"><DeviceStatusBadge device={d} /></td>
                  <td data-label="Venue / Group">{d.venueName ?? '—'}<div className="muted small">{d.groupName ?? 'No group'}</div></td>
                  <td data-label="Now playing">{d.currentAdTitle ?? <span className="muted">—</span>}</td>
                  <td data-label="Last seen">{timeAgo(d.lastSeenAt)}</td>
                  <td data-label="Storage free">{formatMb(d.freeStorageMb)}</td>
                  <td data-label="App">{d.appVersion ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pairOpen && <PairModal lookups={lookups} onClose={() => setPairOpen(false)} />}
    </>
  );
}

function PairModal({ lookups, onClose }: { lookups: Lookups; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { busy, error, run } = useAction();
  const [pairingCode, setCode] = useState('');
  const [name, setName] = useState('');
  const [venueId, setVenueId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const d = await run(() =>
      api.claimDevice({ pairingCode: pairingCode.trim().toUpperCase(), name: name.trim(), venueId, groupId }),
    );
    if (d) {
      toast(`Paired “${d.name}”`);
      navigate(`/screens/${d.id}`);
    }
  };

  return (
    <Modal title="Pair a screen" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <p className="muted">Enter the 6-character code shown on the screen.</p>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Pairing code">
          <input
            className="input input-code"
            required
            maxLength={6}
            minLength={6}
            pattern="[A-Za-z0-9]{6}"
            value={pairingCode}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoFocus
          />
        </Field>
        <Field label="Screen name">
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Downtown Gym – Entrance" />
        </Field>
        <Field label="Venue"><IdSelect options={lookups.venues} value={venueId} onChange={setVenueId} /></Field>
        <Field label="Group"><IdSelect options={lookups.groups} value={groupId} onChange={setGroupId} /></Field>
        <p className="muted small">The screen plays every live ad that targets all screens, its group, or this screen.</p>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Pairing…' : 'Pair screen'}</button>
        </div>
      </form>
    </Modal>
  );
}
