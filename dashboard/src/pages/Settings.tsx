import { useState, type FormEvent } from 'react';
import { Upload, Plus } from 'lucide-react';
import { api, uploadToUrl } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { AppRelease, Group, PlayerSettingsUpdate, Venue } from '../types';
import { Button } from '../components/Button';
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
      <PageHeader
        eyebrow="WORKSPACE"
        title={<>Network <em>settings</em></>}
        subtitle="Player controls, venues, screen groups and player app releases."
      />
      <PlayerCard canEdit={canEdit} />
      <VenuesCard canEdit={canEdit} />
      <GroupsCard canEdit={canEdit} />
      <ReleasesCard canEdit={canEdit} />
    </>
  );
}

/* ---------------- Player (all screens) ---------------- */

function PlayerCard({ canEdit }: { canEdit: boolean }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.playerSettings(), []);
  const [pin, setPin] = useState('');
  const [timings, setTimings] = useState<{ heartbeatSec: string; commandPollSec: string; manifestPollSec: string } | null>(null);
  const { busy, error: saveError, run } = useAction();

  const s = data;
  const t = timings ?? (s ? { heartbeatSec: String(s.heartbeatSec), commandPollSec: String(s.commandPollSec), manifestPollSec: String(s.manifestPollSec) } : null);

  const save = async (b: PlayerSettingsUpdate, message: string) => {
    const r = await run(() => api.savePlayerSettings(b));
    if (r) {
      toast(message);
      await reload();
    }
    return r;
  };

  const savePin = async (e: FormEvent) => {
    e.preventDefault();
    if (await save({ exitPin: pin }, 'Exit PIN saved — screens pick it up within a few minutes')) setPin('');
  };

  const saveTimings = async (e: FormEvent) => {
    e.preventDefault();
    if (!t) return;
    const r = await save(
      { heartbeatSec: Number(t.heartbeatSec), commandPollSec: Number(t.commandPollSec), manifestPollSec: Number(t.manifestPollSec) },
      'Sync timings saved',
    );
    if (r) setTimings(null);
  };

  return (
    <Card title="Player (all screens)">
      <ErrorBox error={error} onRetry={reload} />
      {saveError && <div className="alert alert-error">{saveError}</div>}
      {loading && !s ? <Loading /> : s && (
        <div className="form">
          <h3 className="subhead">Exit PIN</h3>
          <p className="muted small">
            To leave the player on a TV: press OK on the remote 5 times, enter this PIN, then choose <strong>Exit to TV home</strong>.
            {s.exitPinSet ? ' A PIN is set.' : ' No PIN set yet — screens use their local PIN (default 1234).'}
          </p>
          {canEdit && (
            <form className="form-row" onSubmit={savePin}>
              <input className="input" type="password" inputMode="numeric" autoComplete="new-password" placeholder="New PIN (4–8 digits)"
                pattern="\d{4,8}" required value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
              <Button type="submit" variant="primary" loading={busy}>{s.exitPinSet ? 'Change PIN' : 'Set PIN'}</Button>
              {s.exitPinSet && (
                <ConfirmButton title="Remove the exit PIN?" message="Screens fall back to their local PIN (default 1234)." danger confirmLabel="Remove"
                  onConfirm={() => save({ exitPin: null }, 'Exit PIN removed')}>
                  Remove
                </ConfirmButton>
              )}
            </form>
          )}

          <h3 className="subhead">App updates</h3>
          <label className="switch-row">
            <input type="checkbox" className="switch" checked={s.autoUpdate} disabled={!canEdit || busy}
              onChange={(e) => save({ autoUpdate: e.target.checked }, e.target.checked ? 'Auto-update on' : 'Auto-update off')} />
            <span>
              <strong>Auto-update screens</strong>{' '}
              <span className="small">
                — {s.autoUpdate
                  ? `screens install ${s.latestRelease ? `${s.latestRelease.versionName} (code ${s.latestRelease.versionCode})` : 'the newest release'} by themselves`
                  : 'off: screens only update when you push a release'}
              </span>
            </span>
          </label>
          <p className="muted small">Silent on screens set up as device owner; other screens show an Install prompt on the TV.</p>

          <h3 className="subhead">Sync timings</h3>
          {t && (
            <form className="form" onSubmit={saveTimings}>
              <div className="form-row">
                <Field label="Check for new ads every (s)" hint="30–3600">
                  <input className="input" type="number" min={30} max={3600} required disabled={!canEdit} value={t.manifestPollSec}
                    onChange={(e) => setTimings({ ...t, manifestPollSec: e.target.value })} />
                </Field>
                <Field label="Status report every (s)" hint="30–3600">
                  <input className="input" type="number" min={30} max={3600} required disabled={!canEdit} value={t.heartbeatSec}
                    onChange={(e) => setTimings({ ...t, heartbeatSec: e.target.value })} />
                </Field>
                <Field label="Check for commands every (s)" hint="10–600">
                  <input className="input" type="number" min={10} max={600} required disabled={!canEdit} value={t.commandPollSec}
                    onChange={(e) => setTimings({ ...t, commandPollSec: e.target.value })} />
                </Field>
              </div>
              {canEdit && timings && (
                <div className="form-actions">
                  <Button variant="secondary" onClick={() => setTimings(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" loading={busy}>Save timings</Button>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------------- Venues ---------------- */

function VenuesCard({ canEdit }: { canEdit: boolean }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.venues(), []);
  const [editing, setEditing] = useState<Venue | 'new' | null>(null);
  const items = data?.items ?? [];

  return (
    <Card title="Venues" actions={canEdit && <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus size={16} aria-hidden /> Venue</Button>}>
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
                        <Button size="sm" variant="secondary" onClick={() => setEditing(v)}>Edit</Button>
                        <ConfirmButton size="sm" variant="secondary" danger title={`Delete ${v.name}?`} confirmLabel="Delete"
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
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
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
    <Card title="Screen groups" actions={canEdit && <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus size={16} aria-hidden /> Group</Button>}>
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
                        <Button size="sm" variant="secondary" onClick={() => setEditing(g)}>Edit</Button>
                        <ConfirmButton size="sm" variant="secondary" danger title={`Delete ${g.name}?`} confirmLabel="Delete"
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
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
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
  const toast = useToast();
  const newestReadyId = items.find((r) => r.status === 'ready')?.id;
  // Everything except the 2 newest ready releases (the newest is live; the one before it is the rollback).
  const old = items.filter((r) => r.status === 'ready').slice(2);

  const remove = async (r: AppRelease) => {
    await api.deleteRelease(r.id);
    toast(`Deleted ${r.versionName}`);
    await reload();
  };
  const removeOld = async () => {
    for (const r of old) await api.deleteRelease(r.id);
    toast(`Deleted ${old.length} old release${old.length === 1 ? '' : 's'}`);
    await reload();
  };

  return (
    <Card title="Player app releases" actions={canEdit && (
      <>
        {old.length > 0 && (
          <ConfirmButton size="sm" variant="secondary" danger title="Delete old releases?" confirmLabel={`Delete ${old.length}`}
            message={`Deletes ${old.length} older APK${old.length === 1 ? '' : 's'}, keeping the newest 2. Screens already on them keep working. This can't be undone.`}
            onConfirm={removeOld}>
            Delete old ({old.length})
          </ConfirmButton>
        )}
        <Button size="sm" variant="primary" onClick={() => setUploading(true)}><Upload size={15} aria-hidden /> Upload APK</Button>
      </>
    )}>
      <p className="muted small">Upload an APK signed with the same key and a higher versionCode, then push it to screens — or turn on Auto-update above. Installs are silent on device-owner screens.</p>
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
                    {canEdit && r.status === 'ready' && <Button size="sm" variant="secondary" onClick={() => setPushing(r)}>Push to screens</Button>}
                    {canEdit && r.id !== newestReadyId && (
                      <ConfirmButton size="sm" variant="secondary" danger title={`Delete ${r.versionName}?`} confirmLabel="Delete"
                        message="The APK file is removed. Screens already running it keep working. This can't be undone."
                        onConfirm={() => remove(r)}>
                        Delete
                      </ConfirmButton>
                    )}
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
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Upload</Button>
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
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!selected.length} onClick={submit}>Update {selected.length} screen(s)</Button>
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
