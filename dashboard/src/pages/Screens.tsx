import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowUpDown, Monitor, MoreVertical, Plus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import { useLookups, type Lookups } from '../lookups';
import type { CommandType, Device } from '../types';
import { Button } from '../components/Button';
import { Empty, ErrorBox, Field, PageHeader } from '../components/common';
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
  set_wifi: 'Change Wi-Fi',
  scan_wifi: 'Scan Wi-Fi',
  screen_on: 'Screen on',
  screen_off: 'Screen off (standby)',
};

type SortKey = 'name' | 'status' | 'lastSeenAt';
const PAGE_SIZE = 12;

export function ScreensPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const { lookups } = useLookups();
  const [searchParams, setSearchParams] = useSearchParams();
  const [venueId, setVenueId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [pairOpen, setPairOpen] = useState(() => searchParams.get('pair') === '1');
  const [bulkType, setBulkType] = useState<CommandType | ''>('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [menuId, setMenuId] = useState<number | null>(null);
  // The menu is positioned on screen (fixed) so the table's scroll area can't clip it.
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number }>({ right: 0 });
  const bulk = useAction();
  const navigate = useNavigate();

  useEffect(() => {
    if (searchParams.get('pair') === '1') {
      setPairOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (menuId === null) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, loading, reload } = useAsync(
    () => api.devices({ venueId: venueId ?? '', groupId: groupId ?? '', status, q }),
    [venueId, groupId, status, q],
    15000,
  );
  const rawDevices = data?.items ?? [];

  const devices = useMemo(() => {
    const arr = [...rawDevices];
    arr.sort((a: Device, b: Device) => {
      let va = '';
      let vb = '';
      if (sortKey === 'name') {
        va = (a.name || `Device #${a.id}`).toLowerCase();
        vb = (b.name || `Device #${b.id}`).toLowerCase();
      } else if (sortKey === 'status') {
        va = a.status;
        vb = b.status;
      } else {
        va = a.lastSeenAt ?? '';
        vb = b.lastSeenAt ?? '';
      }
      return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    });
    return arr;
  }, [rawDevices, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(devices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedDevices = devices.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const allSelected = pagedDevices.length > 0 && pagedDevices.every((d) => selected.includes(d.id));

  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleAll = () => setSelected(allSelected ? [] : pagedDevices.map((d) => d.id));
  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc((a) => !a);
    else { setSortKey(k); setSortAsc(true); }
  };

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

  const removeScreen = async (id: number, name: string) => {
    setMenuId(null);
    if (!window.confirm(`Delete "${name}"? Its history is removed and the TV must be paired again.`)) return;
    try {
      await api.deleteDevice(id);
      toast('Screen deleted');
      await reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const quickCmd = async (id: number, cmd: CommandType) => {
    setMenuId(null);
    const r = await bulk.run(() => api.bulkCommand([id], cmd));
    if (r) toast(`${COMMAND_LABELS[cmd]} queued`);
  };

  return (
    <>
      <PageHeader
        eyebrow="NETWORK"
        title={<>Fleet <em>screens</em></>}
        subtitle="Live status refreshes every 15 seconds."
        actions={canEdit && <Button variant="primary" onClick={() => setPairOpen(true)}><Plus size={16} aria-hidden /> Pair a screen</Button>}
      />

      <div className="toolbar">
        <input className="input" placeholder="Search screen name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <IdSelect options={lookups.venues} value={venueId} onChange={(v) => { setVenueId(v); setPage(1); }} emptyLabel="All venues" />
        <IdSelect options={lookups.groups} value={groupId} onChange={(v) => { setGroupId(v); setPage(1); }} emptyLabel="All groups" />
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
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
          <Button variant="primary" loading={bulk.busy} disabled={!bulkType} onClick={sendBulk}>
            <span>Send</span>
          </Button>
          <Button variant="secondary" onClick={() => setSelected([])}>Clear</Button>
          {bulk.error && <span className="text-bad">{bulk.error}</span>}
        </div>
      )}

      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? (
        <div className="table-wrap" style={{ padding: '1rem' }}>
          <div className="skeleton" style={{ height: 220 }} aria-hidden />
        </div>
      ) : !devices.length ? (
        <Empty
          icon={Monitor}
          title="No screens match these filters"
          action={
            canEdit ? (
              <Button variant="primary" onClick={() => setPairOpen(true)}>
                <Plus size={16} aria-hidden /> Pair a screen
              </Button>
            ) : undefined
          }
        >
          Pair a screen or clear your active filters to see connected devices.
        </Empty>
      ) : (
        <div className="table-wrap table-sticky">
          <table className="table table-responsive">
            <thead>
              <tr>
                {canEdit && <th className="col-check"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all" /></th>}
                <th><button type="button" className="th-sort" onClick={() => toggleSort('name')}>Screen <ArrowUpDown size={12} aria-hidden /></button></th>
                <th><button type="button" className="th-sort" onClick={() => toggleSort('status')}>Status <ArrowUpDown size={12} aria-hidden /></button></th>
                <th>Venue / Group</th>
                <th>Now playing</th>
                <th><button type="button" className="th-sort" onClick={() => toggleSort('lastSeenAt')}>Last seen <ArrowUpDown size={12} aria-hidden /></button></th>
                <th>Storage free</th>
                <th>App</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {pagedDevices.map((d) => (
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
                  <td data-label="Last seen" className="mono small">{timeAgo(d.lastSeenAt)}</td>
                  <td data-label="Storage free" className="mono small">{formatMb(d.freeStorageMb)}</td>
                  <td data-label="App" className="mono small">{d.appVersion ?? '—'}</td>
                  <td className="row-actions">
                    <div className="kebab-wrap">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Actions for ${d.name || `Device #${d.id}`}`}
                        aria-expanded={menuId === d.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          const r = e.currentTarget.getBoundingClientRect();
                          const right = window.innerWidth - r.right;
                          // Not enough room below: open upwards.
                          setMenuPos(window.innerHeight - r.bottom < 240 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
                          setMenuId((cur) => (cur === d.id ? null : d.id));
                        }}
                      >
                        <MoreVertical size={16} aria-hidden />
                      </button>
                      {menuId === d.id && (
                        <div className="kebab-menu kebab-fixed" role="menu" style={menuPos}>
                          <button type="button" role="menuitem" onClick={() => { setMenuId(null); navigate(`/screens/${d.id}`); }}>
                            View screen
                          </button>
                          {canEdit && (
                            <>
                              <button type="button" role="menuitem" onClick={() => quickCmd(d.id, 'refresh_playlist')}>
                                Refresh content
                              </button>
                              <button type="button" role="menuitem" onClick={() => quickCmd(d.id, 'restart_app')}>
                                Restart app
                              </button>
                              <button type="button" role="menuitem" className="kebab-danger" onClick={() => removeScreen(d.id, d.name || `Device #${d.id}`)}>
                                Delete screen
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div className="table-pagination">
              <span className="mono muted">Page {safePage} of {totalPages} · {devices.length} screens</span>
              <div className="page-actions">
                <Button size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                <Button size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
              </div>
            </div>
          )}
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
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            <span>Pair screen</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
