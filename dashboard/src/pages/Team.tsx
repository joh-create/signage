import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import { useLookups } from '../lookups';
import type { Role, TeamUser } from '../types';
import { Badge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { ConfirmButton } from '../components/ConfirmButton';
import { Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { formatDateTime, timeAgo } from '../utils';

const ROLE_TONE: Record<Role, 'ok' | 'bad' | 'warn' | 'info' | 'muted'> = {
  admin: 'info', manager: 'ok', agent: 'warn', viewer: 'muted',
};
const ROLE_HELP: Record<Role, string> = {
  admin: 'Full access to everything, including team and settings.',
  manager: 'Manages leads and screens for their locations.',
  agent: 'Works leads in their locations or assigned to them.',
  viewer: 'Read-only access to the whole dashboard.',
};

export function TeamPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const { lookups } = useLookups();
  const state = useAsync(() => api.users(), []);
  const [editing, setEditing] = useState<TeamUser | 'new' | null>(null);

  const venueName = (id: number) => lookups.venues.find((v) => v.id === id)?.name ?? `#${id}`;
  const users = state.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE"
        title={<>Team <em>members</em></>}
        subtitle="People who can log in. Anyone who isn't an admin only sees the screens, ads and reports of the locations (venues) you give them; with no venue chosen they see everything."
        actions={isAdmin && <Button variant="primary" onClick={() => setEditing('new')}>Add person</Button>}
      />
      <ErrorBox error={state.error} onRetry={state.reload} />

      {state.loading && !state.data ? (
        <Loading />
      ) : !users.length ? (
        <Empty>No team members yet.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Locations</th><th>Last login</th><th></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.isActive ? '' : 'row-muted'}>
                  <td data-label="Name">
                    <div className="strong">{u.name} {u.id === user?.id && <span className="muted small">(you)</span>}</div>
                    <div className="muted small">{u.email}</div>
                    {!u.isActive && <Badge tone="muted">Deactivated</Badge>}
                  </td>
                  <td data-label="Role"><Badge tone={ROLE_TONE[u.role as Role]}>{u.role}</Badge></td>
                  <td data-label="Locations" className="small">
                    {u.role === 'admin' || u.role === 'viewer'
                      ? <span className="muted">All</span>
                      : u.venueIds.length
                        ? u.venueIds.map(venueName).join(', ')
                        : <span className="muted">None</span>}
                  </td>
                  <td data-label="Last login" className="small muted nowrap">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'never'}</td>
                  <td className="row-actions">
                    {isAdmin && u.isActive && <Button size="sm" variant="secondary" onClick={() => setEditing(u)}>Edit</Button>}
                    {isAdmin && u.isActive && u.id !== user?.id && (
                      <ConfirmButton
                        size="sm"
                        variant="secondary"
                        title={`Deactivate ${u.name}?`}
                        message="They can no longer log in. Their lead history is kept."
                        confirmLabel="Deactivate"
                        danger
                        onConfirm={async () => {
                          await api.deactivateUser(u.id);
                          toast('User deactivated');
                          await state.reload();
                        }}
                      >
                        Deactivate
                      </ConfirmButton>
                    )}
                    {isAdmin && !u.isActive && <Button size="sm" variant="secondary" onClick={() => setEditing(u)}>Reactivate…</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && isAdmin && (
        <UserModal
          user={editing === 'new' ? null : editing}
          venues={lookups.venues}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await state.reload();
          }}
        />
      )}
    </>
  );
}

function UserModal({
  user, venues, onClose, onSaved,
}: {
  user: TeamUser | null;
  venues: { id: number; name: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const isNew = !user;
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>((user?.role as Role | undefined) ?? 'agent');
  const [venueIds, setVenueIds] = useState<number[]>(user?.venueIds ?? []);
  const [active, setActive] = useState(user?.isActive ?? true);

  const scoped = role === 'manager' || role === 'agent';

  const toggleVenue = (id: number) =>
    setVenueIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isNew && password.length < 8) return setError('Password must be at least 8 characters');
    if (!isNew && password && password.length < 8) return setError('Password must be at least 8 characters');
    const body = {
      name: name.trim(),
      role,
      venueIds: scoped ? venueIds : [],
      ...(isNew ? { email: email.trim().toLowerCase(), password } : {}),
      ...(!isNew ? { isActive: active } : {}),
      ...(password ? { password } : {}),
    };
    const r = await run(() => (isNew ? api.createUser(body) : api.updateUser(user!.id, body)));
    if (r) {
      toast(isNew ? 'Person added' : 'Saved');
      await onSaved();
    }
  };

  return (
    <Modal
      title={isNew ? 'Add person' : `Edit ${user!.name}`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" form="user-form" loading={busy}>Save</Button>
        </>
      }
    >
      <form id="user-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email">
          <input className="input" type="email" required disabled={!isNew} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={isNew ? 'Password' : 'New password'} hint={isNew ? 'At least 8 characters' : 'Leave blank to keep the current password'}>
          <input className="input" type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isNew ? '' : '••••••••'} />
        </Field>
        <Field label="Role" hint={ROLE_HELP[role]}>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="admin">Admin</option>
            <option value="manager">Manager (by location)</option>
            <option value="agent">Agent</option>
            <option value="viewer">Viewer (read-only)</option>
          </select>
        </Field>
        {scoped && (
          <Field label="Locations" hint="Which venues this person covers.">
            {venues.length ? (
              <div className="check-list">
                {venues.map((v) => (
                  <label key={v.id} className="checkbox">
                    <input type="checkbox" checked={venueIds.includes(v.id)} onChange={() => toggleVenue(v.id)} />
                    {v.name}
                  </label>
                ))}
              </div>
            ) : (
              <span className="muted small">No venues yet — add them under Screens.</span>
            )}
          </Field>
        )}
        {!isNew && (
          <label className="switch-row">
            <input type="checkbox" className="switch" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span><strong>{active ? 'Active' : 'Deactivated'}</strong> <span className="small">— {active ? 'can log in' : 'cannot log in'}</span></span>
          </label>
        )}
        {!isNew && user?.lastLoginAt && <p className="muted small">Last login {formatDateTime(user.lastLoginAt)}</p>}
      </form>
    </Modal>
  );
}
