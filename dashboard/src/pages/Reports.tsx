import { useMemo, useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Download, Film, Monitor, Play, Timer } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '../api';
import { useAsync } from '../hooks';
import { useLookups } from '../lookups';
import type { ReportGroupBy, ReportQuery, ReportResult } from '../types';
import { Button } from '../components/Button';
import { Card, ErrorBox, Field, Loading, PageHeader, Stat, ChartTooltip, chartAxis, chartCursor } from '../components/common';
import { IdSelect } from '../components/Selects';
import { useToast } from '../components/Toast';
import { daysAgo, downloadBlob, formatDuration, isoDate } from '../utils';

const numParam = (v: string | null) => (v ? Number(v) : null);

export function ReportsPage() {
  const toast = useToast();
  const [params] = useSearchParams();
  const { lookups } = useLookups();
  const devices = useAsync(() => api.devices(), []);
  const advertisers = useAsync(() => api.advertisers(), []);
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(isoDate(new Date()));
  const [deviceId, setDeviceId] = useState<number | null>(numParam(params.get('deviceId')));
  const [venueId, setVenueId] = useState<number | null>(numParam(params.get('venueId')));
  const [advertiserId, setAdvertiserId] = useState<number | null>(numParam(params.get('advertiserId')));
  const [adId, setAdId] = useState<number | null>(numParam(params.get('adId')));
  const ads = useAsync(() => api.ads({ advertiserId: advertiserId ?? '' }), [advertiserId]);

  const base: ReportQuery = useMemo(
    () => ({
      from, to,
      deviceId: deviceId ?? undefined, venueId: venueId ?? undefined, advertiserId: advertiserId ?? undefined,
      adId: adId ?? undefined,
    }),
    [from, to, deviceId, venueId, advertiserId, adId],
  );
  const valid = !!from && !!to && from <= to;
  const deps = [JSON.stringify(base)];
  const empty: ReportResult = { rows: [], totals: { plays: 0, durationMs: 0 } };
  const byDay = useAsync(() => (valid ? api.report({ ...base, groupBy: 'day' }) : Promise.resolve(empty)), deps);
  const byAd = useAsync(() => (valid ? api.report({ ...base, groupBy: 'ad' }) : Promise.resolve(empty)), deps);
  const byDevice = useAsync(() => (valid ? api.report({ ...base, groupBy: 'device' }) : Promise.resolve(empty)), deps);

  // Fill missing days with zero so the chart shows a continuous range.
  const chartData = useMemo(() => {
    if (!valid) return [];
    const counts = new Map((byDay.data?.rows ?? []).map((r) => [String(r.key).slice(0, 10), r.plays]));
    const out: { date: string; plays: number }[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    const end = new Date(`${to}T00:00:00Z`);
    while (d <= end && out.length < 400) {
      const k = isoDate(d);
      out.push({ date: k.slice(5), plays: counts.get(k) ?? 0 });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }, [byDay.data, from, to, valid]);

  const exportCsv = async (groupBy?: ReportGroupBy) => {
    try {
      const blob = await api.reportCsv({ ...base, groupBy });
      downloadBlob(blob, `plays_${groupBy ?? 'raw'}_${from}_${to}.csv`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const setRange = (days: number) => {
    setFrom(daysAgo(days - 1));
    setTo(isoDate(new Date()));
  };

  const totals = byDay.data?.totals;
  const deviceOptions = (devices.data?.items ?? []).filter((d) => d.status !== 'pending');
  const adOptions = (ads.data?.items ?? []).map((a) => ({ id: a.id, name: a.title }));

  return (
    <>
      <PageHeader
        eyebrow="NETWORK"
        title={<>Proof of <em>play</em></>}
        subtitle="Dates are in UTC and inclusive."
        actions={
          <div className="dropdown-row">
            <Button variant="secondary" onClick={() => exportCsv()} disabled={!valid}><Download size={15} aria-hidden /> CSV (all plays)</Button>
            <Button variant="secondary" onClick={() => exportCsv('day')} disabled={!valid}><Download size={15} aria-hidden /> By day</Button>
            <Button variant="secondary" onClick={() => exportCsv('ad')} disabled={!valid}><Download size={15} aria-hidden /> By ad</Button>
            <Button variant="secondary" onClick={() => exportCsv('device')} disabled={!valid}><Download size={15} aria-hidden /> By screen</Button>
          </div>
        }
      />

      <Card>
        <div className="filters-grid">
          <Field label="From"><DatePicker required value={from} max={to} onChange={setFrom} /></Field>
          <Field label="To"><DatePicker required value={to} min={from} onChange={setTo} /></Field>
          <Field label="Screen"><IdSelect options={deviceOptions} value={deviceId} onChange={setDeviceId} emptyLabel="All screens" /></Field>
          <Field label="Venue"><IdSelect options={lookups.venues} value={venueId} onChange={setVenueId} emptyLabel="All venues" /></Field>
          <Field label="Advertiser">
            <IdSelect options={advertisers.data?.items ?? []} value={advertiserId}
              onChange={(v) => { setAdvertiserId(v); setAdId(null); }} emptyLabel="All advertisers" />
          </Field>
          <Field label="Ad"><IdSelect options={adOptions} value={adId} onChange={setAdId} emptyLabel="All ads" /></Field>
        </div>
        <div className="link-row small">
          <button className="link" onClick={() => setRange(1)}>Today</button>
          <button className="link" onClick={() => setRange(7)}>Last 7 days</button>
          <button className="link" onClick={() => setRange(30)}>Last 30 days</button>
          <button className="link" onClick={() => setRange(90)}>Last 90 days</button>
        </div>
        {!valid && <div className="alert alert-error">“From” must be on or before “To”.</div>}
      </Card>

      <ErrorBox error={byDay.error ?? byAd.error ?? byDevice.error} onRetry={() => { void byDay.reload(); void byAd.reload(); void byDevice.reload(); }} />

      <div className="stats-grid stats-grid-4">
        <Stat icon={Play} label="Total plays" value={totals ? totals.plays.toLocaleString() : '—'} />
        <Stat icon={Timer} label="Total airtime" value={totals ? formatDuration(totals.durationMs) : '—'} />
        <Stat icon={Film} label="Ads played" value={byAd.data ? byAd.data.rows.length : '—'} />
        <Stat icon={Monitor} label="Screens reporting" value={byDevice.data ? byDevice.data.rows.length : '—'} />
      </div>

      <Card title="Plays per day">
        {byDay.loading && !byDay.data ? <Loading /> : (
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--slate-150)" vertical={false} />
                <XAxis dataKey="date" {...chartAxis} />
                <YAxis {...chartAxis} width={50} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={chartCursor} />
                <Bar dataKey="plays" name="Plays" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="grid-2">
        <ReportTable title="By ad" result={byAd.data} loading={byAd.loading} />
        <ReportTable title="By screen" result={byDevice.data} loading={byDevice.loading} />
      </div>
    </>
  );
}

export function ReportTable({ title, result, loading }: { title: string; result: ReportResult | undefined; loading: boolean }) {
  const rows = [...(result?.rows ?? [])].sort((a, b) => b.plays - a.plays);
  const max = rows[0]?.plays ?? 0;
  return (
    <Card title={title}>
      {loading && !result ? <Loading /> : !rows.length ? <p className="muted">No plays in this range.</p> : (
        <div className="table-wrap">
          <table className="table table-compact">
            <thead><tr><th>Name</th><th className="num">Plays</th><th className="num">Airtime</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.key)}>
                  <td>
                    {r.label}
                    <div className="bar-inline"><div style={{ width: `${max ? (r.plays / max) * 100 : 0}%` }} /></div>
                  </td>
                  <td className="num">{r.plays.toLocaleString()}</td>
                  <td className="num nowrap">{formatDuration(r.durationMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
