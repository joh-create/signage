import { useMemo, useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Download, MapPin, Monitor, Play, Timer } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '../api';
import { useAsync } from '../hooks';
import type { ReportGroupBy, ReportQuery, ReportResult } from '../types';
import { Button } from '../components/Button';
import { Card, ErrorBox, Field, Loading, Stat, ChartTooltip, chartAxis, chartCursor } from '../components/common';
import { IdSelect } from '../components/Selects';
import { useToast } from '../components/Toast';
import { daysAgo, downloadBlob, formatDuration, isoDate } from '../utils';
import { ReportTable } from './Reports';
import { ClientHeader } from './ClientAds';

/** Proof of play for the client's own ads (the server pins every query to their advertiser). */
export function ClientAnalyticsPage() {
  const toast = useToast();
  const me = useAsync(() => api.client.me(), []);
  const ads = useAsync(() => api.client.ads(), []);
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(isoDate(new Date()));
  const [adId, setAdId] = useState<number | null>(null);

  const base: ReportQuery = useMemo(() => ({ from, to, adId: adId ?? undefined }), [from, to, adId]);
  const valid = !!from && !!to && from <= to;
  const deps = [JSON.stringify(base)];
  const empty: ReportResult = { rows: [], totals: { plays: 0, durationMs: 0 } };
  const byDay = useAsync(() => (valid ? api.client.report({ ...base, groupBy: 'day' }) : Promise.resolve(empty)), deps);
  const byAd = useAsync(() => (valid ? api.client.report({ ...base, groupBy: 'ad' }) : Promise.resolve(empty)), deps);
  const byDevice = useAsync(() => (valid ? api.client.report({ ...base, groupBy: 'device' }) : Promise.resolve(empty)), deps);
  const byVenue = useAsync(() => (valid ? api.client.report({ ...base, groupBy: 'venue' }) : Promise.resolve(empty)), deps);

  // Label ads with their reference so plays can be matched to invoices / creatives.
  const refs = useMemo(() => new Map((ads.data?.items ?? []).map((a) => [a.id, a.refCode])), [ads.data]);
  const byAdLabelled = useMemo(
    () => byAd.data && { ...byAd.data, rows: byAd.data.rows.map((r) => ({ ...r, label: refs.get(Number(r.key)) ? `${refs.get(Number(r.key))} · ${r.label}` : r.label })) },
    [byAd.data, refs],
  );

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
      downloadBlob(await api.client.reportCsv({ ...base, groupBy }), `plays_${groupBy ?? 'all'}_${from}_${to}.csv`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const setRange = (days: number) => {
    setFrom(daysAgo(days - 1));
    setTo(isoDate(new Date()));
  };

  const totals = byDay.data?.totals;
  const adOptions = (ads.data?.items ?? [])
    .filter((a) => a.reviewStatus === 'approved')
    .map((a) => ({ id: a.id, name: a.refCode ? `${a.refCode} · ${a.title}` : a.title }));

  return (
    <>
      <ClientHeader
        me={me.data}
        title={<>Campaign <em>analytics</em></>}
        actions={
          <div className="dropdown-row">
            <Button variant="secondary" onClick={() => exportCsv()} disabled={!valid}><Download size={15} aria-hidden /> CSV (every play)</Button>
            <Button variant="secondary" onClick={() => exportCsv('day')} disabled={!valid}><Download size={15} aria-hidden /> By day</Button>
          </div>
        }
      />

      <Card>
        <div className="filters-grid">
          <Field label="From"><DatePicker required value={from} max={to} onChange={setFrom} /></Field>
          <Field label="To"><DatePicker required value={to} min={from} onChange={setTo} /></Field>
          <Field label="Ad"><IdSelect options={adOptions} value={adId} onChange={setAdId} emptyLabel="All my ads" /></Field>
        </div>
        <div className="link-row small">
          <button className="link" onClick={() => setRange(1)}>Today</button>
          <button className="link" onClick={() => setRange(7)}>Last 7 days</button>
          <button className="link" onClick={() => setRange(30)}>Last 30 days</button>
          <button className="link" onClick={() => setRange(90)}>Last 90 days</button>
        </div>
        {!valid && <div className="alert alert-error">“From” must be on or before “To”.</div>}
      </Card>

      <ErrorBox error={byDay.error ?? byAd.error ?? byDevice.error ?? byVenue.error}
        onRetry={() => { void byDay.reload(); void byAd.reload(); void byDevice.reload(); void byVenue.reload(); }} />

      <div className="stats-grid stats-grid-4">
        <Stat icon={Play} label="Total plays" value={totals ? totals.plays.toLocaleString() : '—'} />
        <Stat icon={Timer} label="Total airtime" value={totals ? formatDuration(totals.durationMs) : '—'} />
        <Stat icon={Monitor} label="Screens" value={byDevice.data ? byDevice.data.rows.length : '—'} />
        <Stat icon={MapPin} label="Locations" value={byVenue.data ? byVenue.data.rows.length : '—'} />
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
        <ReportTable title="By ad" result={byAdLabelled} loading={byAd.loading} />
        <ReportTable title="By screen" result={byDevice.data} loading={byDevice.loading} />
      </div>
      <ReportTable title="By location" result={byVenue.data} loading={byVenue.loading} />
      <p className="muted small">Dates are in UTC. Each play is logged by the screen when your ad finishes showing.</p>
    </>
  );
}
