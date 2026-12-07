import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { Advertiser, TeamUser } from '../types';
import { Badge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { Card, ErrorBox, Field, Loading } from '../components/common';
import { ConfirmButton } from '../components/ConfirmButton';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { timeAgo } from '../utils';

/** A readable temporary password, e.g. "kite-4821-moss". */
function tempPassword(): string {
  const words = ['kite', 'moss', 'lake', 'fern', 'opal', 'reef', 'dune', 'iris', 'jade', 'palm', 'sage', 'wave'];
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length];
  const num = 1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
  return `${pick()}-${num}-${pick()}`;
}

/** Client (advertiser portal) logins for one advertiser: admins create, reset and disable them. */
export function ClientLogins({ advertiser }: { advertiser: Advertiser }) {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const canSee = isAdmin || user?.role === 'manager';
  const logins = useAsync(() => (canSee ? api.users({ advertiserId: advertiser.id }) : Promise.resolve({ items: [] })), [advertiser.id, canSee]);
  const [editing, setEditing] = useState<TeamUser | 'new' | null>(null);
  if (!canSee) return null;

  const list = logins.data?.items ?? [];
  const portalUrl = `${window.location.origin}/login`;

  return (
    <Card
      title="Client portal logins"
      actions={isAdmin && <Button size="sm" variant="secondary" onClick={() => setEditing('new')}><Plus size={16} aria-hidden /> Add login</Button>}
    >
      <p className="muted small">
        {advertiser.name} can sign in at <span className="code-inline">{portalUrl}</span> to upload ads for approval and see their plays.
      </p>
      <ErrorBox error={logins.error} onRetry={logins.reload} />
      {logins.loading && !logins.data ? <Loading /> : !list.length ? (
        <p className="muted">No logins yet.{isAdmin && ' Add one to give this advertiser access to the portal.'}</p>
      ) : (
        <div className="table-wrap">
          <table className="table table-compact">
            <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Last sign-in</th>{isAdmin && <th />}</tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.isActive ? <Badge tone="ok">Active</Badge> : <Badge tone="muted">Disabled</Badge>}</td>
                  <td className="muted small">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                  {isAdmin && (
                    <td className="nowrap">
                      <button className="link" onClick={() => setEditing(u)}>Edit</button>
                      {' · '}
                      {u.isActive ? (
                        <ConfirmButton asLink className="link text-bad" danger title={`Disable ${u.email}?`} confirmLabel="Disable"
                          message="They can no longer sign in. Their ads keep playing."
                          onConfirm={async () => { await api.deactivateUser(u.id); toast('Login disabled'); await logins.reload(); }}>
                          Disable
                        </ConfirmButton>
                      ) : (
                        <button className="link" onClick={async () => { await api.updateUser(u.id, { isActive: true }); toast('Login enabled'); await logins.reload(); }}>
                          Enable
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <LoginModal advertiser={advertiser} login={editing === 'new' ? undefined : editing} portalUrl={portalUrl}
          onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await logins.reload(); }} />
      )}
    </Card>
  );
}

function LoginModal({ advertiser, login, portalUrl, onClose, onSaved }: {
  advertiser: Advertiser; login?: TeamUser; portalUrl: string; onClose: () => void; onSaved: () => void;
}) {
  const { busy, error, run } = useAction();
  const [name, setName] = useState(login?.name ?? advertiser.contactName ?? advertiser.name);
  const [email, setEmail] = useState(login?.email ?? advertiser.email ?? '');
  const [password, setPassword] = useState(login ? '' : tempPassword());
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = login
      ? await run(() => api.updateUser(login.id, { name: name.trim(), ...(password ? { password } : {}) }))
      : await run(() => api.createUser({ name: name.trim(), email: email.trim(), password, role: 'client', advertiserId: advertiser.id }));
    if (!r) return;
    if (password) setCreated({ email: r.email, password });
    else onSaved();
  };

  if (created) {
    const text = `Sign in to the ${advertiser.name} advertiser portal:\n${portalUrl}\nEmail: ${created.email}\nPassword: ${created.password}`;
    return (
      <Modal title="Login ready" onClose={onSaved}>
        <div className="form">
          <p>Send these details to the client. The password isn’t shown again.</p>
          <pre className="code-block">{text}</pre>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(text)}>Copy</Button>
            <Button variant="primary" onClick={onSaved}>Done</Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={login ? `Edit ${login.email}` : `New login for ${advertiser.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email (their username)">
          <input className="input" type="email" required disabled={!!login} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={login ? 'New password' : 'Temporary password'} hint={login ? 'Leave blank to keep the current password' : 'At least 8 characters'}>
          <div className="input-row">
            <input className="input mono" type="text" autoComplete="new-password" required={!login} minLength={8} value={password}
              onChange={(e) => setPassword(e.target.value)} />
            <Button variant="secondary" onClick={() => setPassword(tempPassword())}>Generate</Button>
          </div>
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{login ? 'Save' : 'Create login'}</Button>
        </div>
      </form>
    </Modal>
  );
}
