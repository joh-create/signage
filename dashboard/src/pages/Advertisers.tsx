import { useMemo, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAction, useAsync } from '../hooks';
import type { Advertiser } from '../types';
import { Button } from '../components/Button';
import { Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

export function AdvertisersPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const advertisers = useAsync(() => api.advertisers(), []);
  const ads = useAsync(() => api.ads(), []);
  const [creating, setCreating] = useState(false);

  /** advertiserId -> number of ads currently set to playing. */
  const playing = useMemo(() => {
    const m = new Map<number, number>();
    for (const ad of ads.data?.items ?? []) {
      if (ad.advertiserId && ad.status === 'ready' && ad.run.active) m.set(ad.advertiserId, (m.get(ad.advertiserId) ?? 0) + 1);
    }
    return m;
  }, [ads.data]);

  const list = advertisers.data?.items ?? [];
  const unassigned = (ads.data?.items ?? []).filter((ad) => !ad.advertiserId).length;

  return (
    <>
      <PageHeader
        eyebrow="ADVERTISING"
        title={<>Active <em>advertisers</em></>}
        subtitle="Pick an advertiser to add and manage their ads."
        actions={canEdit && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden /> New advertiser</Button>}
      />
      <ErrorBox error={advertisers.error} onRetry={advertisers.reload} />
      {advertisers.loading && !advertisers.data ? (
        <Loading />
      ) : !list.length && !unassigned ? (
        <Empty>No advertisers yet. Add your first one, then add their ads.</Empty>
      ) : (
        <div className="adv-grid">
          {unassigned > 0 && (
            <Link to="/advertisers/unassigned" className="adv-card adv-card-muted">
              <div className="adv-name">Unassigned ads</div>
              <div className="muted small">Ads without an advertiser</div>
              <div className="small">{unassigned} {unassigned === 1 ? 'ad' : 'ads'} · open to assign</div>
            </Link>
          )}
          {list.map((a) => (
            <Link key={a.id} to={`/advertisers/${a.id}`} className="adv-card">
              <div className="adv-name">{a.name} {a.code && <span className="ref-code">{a.code}</span>}</div>
              <div className="muted small ellipsis">{[a.phone, a.email].filter(Boolean).join(' · ') || 'No contact details'}</div>
              <div className="small">
                {a.adCount} {a.adCount === 1 ? 'ad' : 'ads'} · <span className={playing.get(a.id) ? 'text-ok' : 'muted'}>{playing.get(a.id) ?? 0} playing</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <AdvertiserModal
          onClose={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            toast('Advertiser added');
            await advertisers.reload();
          }}
        />
      )}
    </>
  );
}

/** Create or edit an advertiser: name, phone, email and the short code used in ad references. */
export function AdvertiserModal({ advertiser, onClose, onSaved }: { advertiser?: Advertiser; onClose: () => void; onSaved: (a: Advertiser) => void }) {
  const { busy, error, run } = useAction();
  const [name, setName] = useState(advertiser?.name ?? '');
  const [phone, setPhone] = useState(advertiser?.phone ?? '');
  const [email, setEmail] = useState(advertiser?.email ?? '');
  const [code, setCode] = useState(advertiser?.code ?? '');
  const locked = !!advertiser?.codeLocked;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body: Partial<Advertiser> = { name: name.trim(), phone: phone.trim() || null, email: email.trim() || null };
    if (!locked && code.trim()) body.code = code.trim().toUpperCase();
    const r = await run(() => (advertiser ? api.updateAdvertiser(advertiser.id, body) : api.createAdvertiser(body)));
    if (r) onSaved(r);
  };

  return (
    <Modal title={advertiser ? 'Edit advertiser' : 'New advertiser'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Phone"><input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Ad reference code">
          <input className="input mono" value={code} disabled={locked} maxLength={10} placeholder="Auto from name, e.g. ACME"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <span className="muted small">
            {locked
              ? `Locked: their ads are numbered ELB-${code}-001, -002, …`
              : `Their ads will be numbered ELB-${code || 'CODE'}-001, -002, … (2–10 letters or digits)`}
          </span>
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
