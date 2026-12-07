import { useMemo, useState } from 'react';
import { Image as ImageIcon, Play, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAsync } from '../hooks';
import type { Ad } from '../types';
import { AdForm } from '../components/AdForm';
import { Button } from '../components/Button';
import { BackLink, Empty, ErrorBox, Loading } from '../components/common';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toast';
import { adStatusLine, daysAgo, formatDuration, isoDate } from '../utils';
import { AdvertiserModal } from './Advertisers';
import { ClientLogins } from './ClientLogins';
import { Badge } from '../components/StatusBadge';

const last7 = () => ({ from: daysAgo(6), to: isoDate(new Date()), groupBy: 'ad' as const });

export function AdvertiserDetailPage() {
  const param = useParams().id;
  return param === 'unassigned' ? <UnassignedAds /> : <AdvertiserAds id={Number(param)} />;
}

function AdvertiserAds({ id }: { id: number }) {
  const navigate = useNavigate();
  const { canEdit } = useAuth();
  const toast = useToast();
  const advertiser = useAsync(() => api.advertiser(id), [id]);
  const ads = useAsync(() => api.ads({ advertiserId: id }), [id]);
  const plays = useAsync(() => api.report({ ...last7(), advertiserId: id }), [id]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  const a = advertiser.data;
  if (advertiser.loading && !a) return <Loading />;
  if (!a) return <><ErrorBox error={advertiser.error} /><Empty>Advertiser not found. <Link to="/advertisers">Back to advertisers</Link></Empty></>;
  const list = ads.data?.items ?? [];
  const reload = () => Promise.all([ads.reload(), plays.reload(), advertiser.reload()]);

  return (
    <>
      <div className="page-header">
        <div>
          <BackLink to="/advertisers">Advertisers</BackLink>
          <h1>{a.name} {a.code && <span className="ref-code ref-code-lg" title="Advertiser code used in ad references">{a.code}</span>}</h1>
          <p className="muted small">
            {[a.phone, a.email].filter(Boolean).join(' · ') || 'No contact details'}
            {canEdit && <> · <button className="link" onClick={() => setEditing(true)}>Edit details</button></>}
            {canEdit && ads.data && !list.length && (
              <> · <ConfirmButton asLink className="link text-bad" danger title={`Delete ${a.name}?`} confirmLabel="Delete"
                onConfirm={async () => { await api.deleteAdvertiser(a.id); toast('Advertiser deleted'); navigate('/advertisers'); }}>
                Delete
              </ConfirmButton></>
            )}
          </p>
        </div>
          {canEdit && (
            <div className="page-actions">
              <Button variant="secondary" to={`/reports?advertiserId=${a.id}`}>View report</Button>
              <Button variant="primary" size="lg" onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Add ad</Button>
            </div>
          )}
          {!canEdit && (
            <div className="page-actions">
              <Button variant="secondary" to={`/reports?advertiserId=${a.id}`}>View report</Button>
            </div>
          )}
      </div>

      <AdGrid ads={ads} plays={plays.data?.rows} empty="No ads yet. Click “+ Add ad” to upload a photo or video." onSaved={reload} />

      <ClientLogins advertiser={a} />

      {adding && <AdForm advertiserId={a.id} onClose={() => setAdding(false)} onSaved={async () => { setAdding(false); await reload(); }} />}
      {editing && (
        <AdvertiserModal advertiser={a} onClose={() => setEditing(false)}
          onSaved={async () => { setEditing(false); toast('Saved'); await advertiser.reload(); }} />
      )}
    </>
  );
}

/** Ads uploaded without an advertiser (e.g. before advertisers were set up) — open one to assign it. */
function UnassignedAds() {
  const ads = useAsync(() => api.ads().then((r) => ({ items: r.items.filter((ad) => !ad.advertiserId) })), []);
  const plays = useAsync(() => api.report(last7()), []);
  return (
    <>
      <div className="page-header">
        <div>
          <BackLink to="/advertisers">Advertisers</BackLink>
          <h1>Unassigned ads</h1>
          <p className="muted small">Open an ad and choose its advertiser.</p>
        </div>
      </div>
      <AdGrid ads={ads} plays={plays.data?.rows} chooseAdvertiser empty="All ads belong to an advertiser." onSaved={() => Promise.all([ads.reload(), plays.reload()])} />
    </>
  );
}

function AdGrid({ ads, plays, empty, chooseAdvertiser, onSaved }: {
  ads: { data?: { items: Ad[] }; loading: boolean; error: string | null; reload: () => Promise<void> };
  plays?: { key: string | number; plays: number }[];
  empty: string;
  chooseAdvertiser?: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { canEdit } = useAuth();
  const [open, setOpen] = useState<Ad | null>(null);
  const playsByAd = useMemo(() => new Map((plays ?? []).map((r) => [Number(r.key), r.plays])), [plays]);
  const list = ads.data?.items ?? [];

  if (ads.loading && !ads.data) return <Loading />;
  return (
    <>
      <ErrorBox error={ads.error} onRetry={ads.reload} />
      {!list.length ? (
        <Empty>{empty}</Empty>
      ) : (
        <div className="media-grid">
          {list.map((ad) => {
            const status = adStatusLine(ad);
            return (
              <button key={ad.id} className="media-card ad-card" onClick={() => setOpen(ad)} disabled={!canEdit}>
                <div className="media-thumb"><AdThumb ad={ad} /></div>
                <div className="media-body">
                  {ad.refCode && <div className="ref-code" title="Ad reference">{ad.refCode}</div>}
                  <div className="strong ellipsis" title={ad.title}>{ad.title}</div>
                  {ad.reviewStatus === 'pending' ? <div><Badge tone="warn">Waiting for approval</Badge></div>
                    : ad.reviewStatus === 'rejected' ? <div><Badge tone="bad">Rejected</Badge></div>
                    : <div className={`small status-${status.tone}`}>{status.text}</div>}
                  <div className="muted small">
                    {ad.type === 'video' ? 'Video' : 'Photo'} · {formatDuration(ad.type === 'video' ? ad.durationMs : ad.defaultDurationMs)}
                    {' · '}{playsByAd.get(ad.id) ?? 0} plays last 7 days
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {open && (
        <AdForm ad={open} chooseAdvertiser={chooseAdvertiser} onClose={() => setOpen(null)}
          onSaved={async () => { setOpen(null); await onSaved(); }} />
      )}
    </>
  );
}

function AdThumb({ ad }: { ad: Ad }) {
  if (!ad.url) return <div className="thumb thumb-empty">{ad.type === 'video' ? <Play size={18} aria-hidden /> : <ImageIcon size={18} aria-hidden />}</div>;
  return ad.type === 'image' ? (
    <img className="thumb" src={ad.url} alt="" loading="lazy" />
  ) : (
    <div className="thumb thumb-video">
      <video src={`${ad.url}#t=0.5`} muted preload="metadata" playsInline />
      <span className="thumb-play" aria-hidden><Play size={16} fill="currentColor" /></span>
    </div>
  );
}
