import type { AdRun } from './types';

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatMb(mb: number | null | undefined): string {
  return mb == null ? '—' : formatBytes(mb * 1024 * 1024);
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatUptime(sec: number | null | undefined): string {
  if (sec == null) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 0) return 'just now';
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** YYYY-MM-DD in UTC (reports are UTC-based). */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return isoDate(d);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function formatDays(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.join() === '1,2,3,4,5') return 'Weekdays';
  if (sorted.join() === '6,7') return 'Weekends';
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (consecutive && sorted.length >= 3) return `${DAY_LABELS[sorted[0] - 1]}–${DAY_LABELS[sorted[sorted.length - 1] - 1]}`;
  return sorted.map((d) => DAY_LABELS[d - 1]).join(', ');
}

export function signalLabel(rssi: number | null | undefined): string {
  if (rssi == null) return '—';
  const q = rssi >= -55 ? 'Excellent' : rssi >= -67 ? 'Good' : rssi >= -75 ? 'Fair' : 'Weak';
  return `${q} (${rssi} dBm)`;
}


export function classNames(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/* ---------------- Ad run rules ---------------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayMonth(iso: string, withYear: boolean): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

/** '1–31 Dec', '28 Nov – 3 Dec', 'from 1 Dec', 'until 31 Dec', or '' when open-ended. */
export function formatDateRange(start: string | null, end: string | null): string {
  const thisYear = String(new Date().getFullYear());
  const yr = (iso: string) => !iso.startsWith(thisYear);
  if (!start && !end) return '';
  if (start && !end) return `from ${dayMonth(start, yr(start))}`;
  if (!start && end) return `until ${dayMonth(end, yr(end))}`;
  const s = start as string;
  const e = end as string;
  if (s === e) return dayMonth(s, yr(s));
  if (s.slice(0, 7) === e.slice(0, 7)) return `${Number(s.slice(8))}–${dayMonth(e, yr(e))}`;
  const showYear = s.slice(0, 4) !== e.slice(0, 4) || yr(e);
  return `${dayMonth(s, showYear)} – ${dayMonth(e, showYear)}`;
}

/** '06:00–10:00', or null for all day. */
export function formatHours(start: string | null, end: string | null): string | null {
  return start && end && start !== end ? `${start}–${end}` : null;
}

export interface RunLike {
  active: boolean; playsPerLoop: number; days: number[]; startTime: string | null; endTime: string | null;
  startDate: string | null; endDate: string | null; targetAll: boolean; groupIds: number[]; venueIds?: number[]; deviceIds: number[]; noScreens?: boolean;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 'All screens' / '2 groups, 1 screen' / 'No screens'. */
export function targetSummary(run: Pick<RunLike, 'targetAll' | 'groupIds' | 'venueIds' | 'deviceIds'>): string {
  if (run.targetAll) return 'All screens';
  const parts = [];
  if (run.venueIds?.length) parts.push(plural(run.venueIds.length, 'venue'));
  if (run.groupIds.length) parts.push(plural(run.groupIds.length, 'group'));
  if (run.deviceIds.length) parts.push(plural(run.deviceIds.length, 'screen'));
  return parts.length ? parts.join(', ') : 'No screens';
}

/** When the ad plays, e.g. 'Weekdays 06:00–10:00' or 'Every day'. */
export function whenSummary(run: Pick<RunLike, 'days' | 'startTime' | 'endTime'>): string {
  const days = run.days.length ? run.days : [1, 2, 3, 4, 5, 6, 7];
  const hours = formatHours(run.startTime, run.endTime);
  const d = formatDays(days);
  return hours ? `${d} ${hours}` : d;
}

/** Plain-language sentence, e.g. 'Plays 3× per loop on all screens, Weekdays 06:00–10:00, 1–31 Dec'. */
export function runSummary(run: RunLike, targetLabel?: string): string {
  const target = (targetLabel ?? targetSummary(run)).replace(/^All screens$/, 'all screens');
  const parts = [`Plays ${run.playsPerLoop}× per loop on ${target}`, whenSummary(run)];
  const dates = formatDateRange(run.startDate, run.endDate);
  if (dates) parts.push(dates);
  const s = parts.join(', ');
  return run.active ? s : `Paused — ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
}

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Run rules for a new ad: playing on all screens, every day, all day, 1× per loop, priority 5. */
export const DEFAULT_RUN: AdRun = {
  active: true, priority: 5, playsPerLoop: 1, startDate: null, endDate: null,
  days: ALL_DAYS, startTime: null, endTime: null, targetAll: true, groupIds: [], venueIds: [], deviceIds: [],
};

/** Today's date in the browser's timezone, YYYY-MM-DD. */
export const localToday = () => new Date().toLocaleDateString('en-CA');

/** One plain-language status line for an ad card, e.g. 'Playing · 3× per loop · All screens · Weekdays 06:00–10:00'. */
export function adStatusLine(ad: { status: string; run: RunLike }): { text: string; tone: 'ok' | 'warn' | 'muted' } {
  const { run } = ad;
  if (ad.status !== 'ready') return { text: 'Processing upload…', tone: 'warn' };
  if (run.noScreens) return { text: 'No screens — the venue, group or screen it targeted was deleted. Edit the ad to choose where it plays.', tone: 'warn' };
  if (!run.active) return { text: 'Paused', tone: 'muted' };
  const today = localToday();
  if (run.endDate && run.endDate < today) return { text: `Ended ${formatDateRange(run.endDate, run.endDate)}`, tone: 'muted' };
  if (run.startDate && run.startDate > today) return { text: `Starts ${formatDateRange(run.startDate, run.startDate)}`, tone: 'warn' };
  const parts = ['Playing', `${run.playsPerLoop}× per loop`, targetSummary(run), whenSummary(run)];
  if (run.endDate) parts.push(`until ${formatDateRange(run.endDate, run.endDate)}`);
  return { text: parts.join(' · '), tone: 'ok' };
}

/** Status of an ad as a client sees it (review first, then whether it is running). */
export function clientAdStatus(ad: {
  reviewStatus: 'pending' | 'approved' | 'rejected'; active: boolean; startDate: string | null; endDate: string | null;
}): { label: string; tone: 'ok' | 'bad' | 'warn' | 'info' | 'muted' } {
  if (ad.reviewStatus === 'pending') return { label: 'Waiting for approval', tone: 'warn' };
  if (ad.reviewStatus === 'rejected') return { label: 'Not approved', tone: 'bad' };
  const today = localToday();
  if (ad.endDate && ad.endDate < today) return { label: 'Ended', tone: 'muted' };
  if (!ad.active) return { label: 'Paused', tone: 'muted' };
  if (ad.startDate && ad.startDate > today) return { label: `Starts ${formatDateRange(ad.startDate, ad.startDate)}`, tone: 'info' };
  return { label: 'Live', tone: 'ok' };
}

/** "Screen A, Screen B +3 more" (or "All screens"). */
export function screensLabel(targetAll: boolean, names: string[], max = 3): string {
  if (targetAll) return 'All screens';
  if (!names.length) return 'No screens';
  return names.length > max ? `${names.slice(0, max).join(', ')} +${names.length - max} more` : names.join(', ');
}
