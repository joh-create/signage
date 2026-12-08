// TV health: a 0-100 score from what the screen reports, plus the reasons behind it.
// Pure functions (see test/health.test.js); data/health.js gathers the inputs.

export const ONLINE_GAP_CAP_SEC = 120; // contact gaps longer than this count as offline time

export function healthLevel(score) {
  return score >= 80 ? 'good' : score >= 55 ? 'fair' : 'poor';
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * @param {{status:string, online:boolean, onlinePct24h:number|null, freeStoragePct:number|null,
 *          wifiRssi:number|null, lastError:string|null, uptimeSec:number|null}} i
 * @returns {{score:number, level:'good'|'fair'|'poor', factors:{key:string,label:string,points:number,max:number,note:string}[]}}
 */
export function computeHealth(i) {
  const factors = [];

  // Connectivity (45): share of the last 24 h the screen was reachable; nothing counts while offline now.
  const pct = i.onlinePct24h;
  const conn = pct == null ? 0 : Math.round(clamp(pct, 0, 100) * 0.45);
  factors.push({
    key: 'connectivity', label: 'Connectivity', max: 45, points: i.online ? conn : Math.min(conn, 10),
    note: !i.online ? 'Offline right now' : pct == null ? 'No data yet' : `Reachable ${Math.round(pct)}% of the last 24 h`,
  });

  // Storage (20)
  const s = i.freeStoragePct;
  factors.push({
    key: 'storage', label: 'Storage', max: 20,
    points: s == null ? 10 : s >= 20 ? 20 : s >= 10 ? 12 : s >= 5 ? 5 : 0,
    note: s == null ? 'Not reported' : `${Math.round(s)}% free`,
  });

  // Wi-Fi signal (15)
  const r = i.wifiRssi;
  factors.push({
    key: 'signal', label: 'Wi-Fi signal', max: 15,
    points: r == null ? 7 : r >= -60 ? 15 : r >= -70 ? 11 : r >= -80 ? 6 : 2,
    note: r == null ? 'Not reported (cable or unknown)' : `${r} dBm`,
  });

  // Errors (10)
  factors.push({
    key: 'errors', label: 'Errors', max: 10, points: i.lastError ? 3 : 10,
    note: i.lastError ? 'Player reported an error' : 'No errors',
  });

  // Stability (10): a TV that restarted recently is flapping (power cuts, crashes).
  const up = i.uptimeSec;
  factors.push({
    key: 'stability', label: 'Stability', max: 10,
    points: up == null ? 5 : up >= 6 * 3600 ? 10 : up >= 3600 ? 7 : 3,
    note: up == null ? 'Not reported' : up >= 3600 ? `Running for ${Math.floor(up / 3600)} h` : 'Restarted within the last hour',
  });

  // A screen we can't reach can't be "fair" however good its last readings were.
  const raw = factors.reduce((a, f) => a + f.points, 0);
  const score = i.online ? raw : Math.min(raw, 40);
  return { score, level: healthLevel(score), factors };
}
