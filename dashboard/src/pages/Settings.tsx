import { useState, type FormEvent } from 'react';
import { api, uploadToUrl } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { AppRelease, Group, Venue } from '../types';
import { Card, Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { ConfirmButton } from '../components/ConfirmButton';
import { Modal } from '../components/Modal';
import { Badge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { formatBytes, timeAgo } from '../utils';

const TIMEZONES: string[] =
  (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ??
  ['UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];

export function SettingsPage() {
  const { canEdit } = useAuth();
  return (
    <>
      <PageHeader title="Settings" subtitle="Venues, screen groups and player app releases." />
      <VenuesCard canEdit={canEdit} />
      <GroupsCard canEdit={canEdit} />
      <ReleasesCard canEdit={canEdit} />
    </>
  );
}

/* ---------------- Venues ---------------- */

function VenuesCard({ canEdit }: { canEdit: boolean }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.venues(), []);
  const [editing, setEditing] = useState<Venue | 'new' | null>(null);
  const items = data?.items ?? [];

  return (
    <Card title="Venues" actions={canEdit && <button className="btn btn-sm btn-primary" onClick={() => setEditing('new')}>+ Venue</button>}>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : !items.length ? <Empty>No venues yet.</Empty> : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead><tr><th>Name</th><th>Address</th><th>Timezone</th><th>Screens</th><th /></tr></thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id}>
                  <td data-label="Name" className="strong">{v.name}</td>
                  <td data-label="Address">{[v.address, v.city].filter(Boolean).join(', ') || '—'}</td>
                  <td data-label="Timezone">{v.timezone}</td>
                  <td data-label="Screens">{v.deviceCount}</td>
                  <td className="row-actions">
                    {canEdit && (
                      <>
                        <button className="btn btn-sm" onClick={() => setEditing(v)}>Edit</button>
                        <ConfirmButton className="btn btn-sm" danger title={`Delete ${v.name}?`} confirmLabel="Delete"
                          message="Venues with screens attached cannot be deleted."
                          onConfirm={async () => { await api.deleteVenue(v.id); toast('Venue deleted'); await reload(); }}>
                          Delete
                        </ConfirmButton>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <VenueModal venue={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); toast('Venue saved'); await reload(); }} />
      )}
    </Card>
  );
}

function VenueModal({ venue, onClose, onSaved }: { venue: Venue | null; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [name, setName] = useState(venue?.name ?? '');
  const [address, setAddress] = useState(venue?.address ?? '');
  const [city, setCity] = useState(venue?.city ?? '');
  const [timezone, setTimezone] = useState(venue?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { name: name.trim(), address: address.trim() || null, city: city.trim() || null, timezone };
    const r = await run(() => (venue ? api.updateVenue(venue.id, body) : api.createVenue(body)));
    if (r) onSaved();
  };

  return (
    <Modal title={venue ? 'Edit venue' : 'New venue'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Address"><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <Field label="City"><input className="input" value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Timezone" hint="Ad days and hours on this venue's screens use this timezone.">
          <select className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {!TIMEZONES.includes(timezone) && <option value={timezone}>{timezone}</option>}
            {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
          </select>
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Groups ---------------- */

function GroupsCard({ canEdit }: { canEdit: boolean }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.groups(), []);
  const [editing, setEditing] = useState<Group | 'new' | null>(null);
  const items = data?.items ?? [];

  return (
    <Card title="Screen groups" actions={canEdit && <button className="btn btn-sm btn-primary" onClick={() => setEditing('new')}>+ Group</button>}>
      <p className="muted small">Group screens (e.g. “Gyms – North”) so you can target ads at the whole group.</p>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : !items.length ? <Empty>No groups yet.</Empty> : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead><tr><th>Name</th><th>Screens</th><th /></tr></thead>
            <tbody>
              {items.map((g) => (
                <tr key={g.id}>
                  <td data-label="Name" className="strong">{g.name}</td>
                  <td data-label="Screens">{g.deviceCount}</td>
                  <td className="row-actions">
                    {canEdit && (
                      <>
                        <button className="btn btn-sm" onClick={() => setEditing(g)}>Edit</button>
                        <ConfirmButton className="btn btn-sm" danger title={`Delete ${g.name}?`} confirmLabel="Delete"
                          message="Screens in this group will have no group."
                          onConfirm={async () => { await api.deleteGroup(g.id); toast('Group deleted'); await reload(); }}>
                          Delete
                        </ConfirmButton>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <GroupModal group={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); toast('Group saved'); await reload(); }} />
      )}
    </Card>
  );
}

function GroupModal({ group, onClose, onSaved }: { group: Group | null; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [name, setName] = useState(group?.name ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { name: name.trim() };
    const r = await run(() => (group ? api.updateGroup(group.id, body) : api.createGroup(body)));
    if (r) onSaved();
  };

  return (
    <Modal title={group ? 'Edit group' : 'New group'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- App releases (OTA) ---------------- */

function ReleasesCard({ canEdit }: { canEdit: boolean }) {
  const { data, error, loading, reload } = useAsync(() => api.releases(), []);
  const [uploading, setUploading] = useState(false);
  const [pushing, setPushing] = useState<AppRelease | null>(null);
  const items = [...(data?.items ?? [])].sort((a, b) => b.versionCode - a.versionCode);

  return (
    <Card title="Player app releases" actions={canEdit && <button className="btn btn-sm btn-primary" onClick={() => setUploading(true)}>⬆ Upload APK</button>}>
      <p className="muted small">Upload a signed release APK (same signing key, higher versionCode), then push it to screens. Installs are silent (device owner).</p>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : !items.length ? <Empty>No releases uploaded.</Empty> : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead><tr><th>Version</th><th>Code</th><th>Size</th><th>Status</th><th>Uploaded</th><th>Notes</th><th /></tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td data-label="Version" className="strong">{r.versionName}</td>
                  <td data-label="Code">{r.versionCode}</td>
                  <td data-label="Size">{formatBytes(r.sizeBytes)}</td>
                  <td data-label="Status"><Badge tone={r.status === 'ready' ? 'ok' : 'warn'}>{r.status}</Badge></td>
                  <td data-label="Uploaded">{timeAgo(r.createdAt)}</td>
                  <td data-label="Notes" className="small">{r.notes ?? ''}</td>
                  <td className="row-actions">
                    {canEdit && r.status === 'ready' && <button className="btn btn-sm" onClick={() => setPushing(r)}>Push to screens</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {uploading && <UploadReleaseModal onClose={() => setUploading(false)} onDone={async () => { setUploading(false); await reload(); }} />}
      {pushing && <PushReleaseModal release={pushing} onClose={() => setPushing(null)} />}
    </Card>
  );
}

function UploadReleaseModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [versionCode, setVersionCode] = useState('');
  const [versionName, setVersionName] = useState('');
  const [notes, setNotes] = useState('');
  const [progress, setProgress] = useState(0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Choose an APK file');
    if (!file.name.toLowerCase().endsWith('.apk')) return setError('File must be an .apk');
    const r = await run(async () => {
      const target = await api.releaseUploadUrl({
        versionCode: Number(versionCode), versionName: versionName.trim(), sizeBytes: file.size, notes: notes.trim() || undefined,
      });
      await uploadToUrl(target, file, setProgress);
      return api.completeRelease(target.releaseId);
    });
    if (r) {
      toast(`Release ${r.versionName} ready`);
      onDone();
    }
  };

  return (
    <Modal title="Upload player APK" onClose={() => !busy && onClose()}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="APK file">
          <input className="input" type="file" accept=".apk,application/vnd.android.package-archive" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <div className="form-row">
          <Field label="versionCode" hint="Must be higher than the installed one">
            <input className="input" type="number" min={1} required value={versionCode} onChange={(e) => setVersionCode(e.target.value)} />
          </Field>
          <Field label="versionName"><input className="input" required placeholder="1.2.0" value={versionName} onChange={(e) => setVersionName(e.target.value)} /></Field>
        </div>
        <Field label="Release notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {busy && <div className="progress"><div className="progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? `Uploading ${Math.round(progress * 100)}%` : 'Upload'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PushReleaseModal({ release, onClose }: { release: AppRelease; onClose: () => void }) {
  const toast = useToast();
  const { busy, error, run } = useAction();
  const devices = useAsync(() => api.devices({ status: 'online' }), []);
  const [selected, setSelected] = useState<number[]>([]);
  const list = (devices.data?.items ?? []).filter((d) => d.status === 'active');
  const allSelected = list.length > 0 && list.every((d) => selected.includes(d.id));

  const submit = async () => {
    const r = await run(() => api.bulkCommand(selected, 'update_app', { releaseId: release.id }));
    if (r) {
      toast(`Update queued for ${r.items.length} screen(s)`);
      onClose();
    }
  };

  return (
    <Modal
      title={`Push ${release.versionName} to screens`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !selected.length} onClick={submit}>Update {selected.length} screen(s)</button>
        </>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      <p className="muted small">Only online screens are listed. Tip: update one screen first and check it before rolling out.</p>
      {devices.loading && !devices.data ? <Loading /> : (
        <div className="check-list">
          <label className="checkbox strong">
            <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? [] : list.map((d) => d.id))} /> Select all
          </label>
          {list.map((d) => (
            <label key={d.id} className="checkbox">
              <input type="checkbox" checked={selected.includes(d.id)}
                onChange={() => setSelected((s) => (s.includes(d.id) ? s.filter((x) => x !== d.id) : [...s, d.id]))} />
              {d.name} <span className="muted small">(v{d.appVersion ?? '?'} · {d.venueName ?? 'no venue'})</span>
            </label>
          ))}
          {!list.length && <p className="muted">No online screens.</p>}
        </div>
      )}
    </Modal>
  );
}
