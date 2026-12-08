// Pure SQL builders for proof-of-play reports. Date boundaries are UTC.

export const GROUP_BY = ['ad', 'device', 'day', 'venue'];

const GROUPS = {
  ad: { key: 'pl.ad_id', label: "COALESCE(a.title, CONCAT('Ad #', pl.ad_id))" },
  device: { key: 'pl.device_id', label: "COALESCE(d.name, CONCAT('Deleted screen #', pl.device_id))" },
  venue: { key: 'COALESCE(v.id, 0)', label: "COALESCE(v.name, '(no venue)')" },
  day: { key: "DATE_FORMAT(pl.started_at, '%Y-%m-%d')", label: "DATE_FORMAT(pl.started_at, '%Y-%m-%d')" },
};

const FROM = `FROM play_logs pl
  LEFT JOIN ads a ON a.id = pl.ad_id
  LEFT JOIN devices d ON d.id = pl.device_id
  LEFT JOIN venues v ON v.id = d.venue_id`;

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

/** WHERE clause for the shared filters. `to` is inclusive. */
export function buildWhere(p) {
  const where = ['pl.started_at >= ?', 'pl.started_at < ?'];
  const values = [new Date(`${p.from}T00:00:00Z`), addDays(p.to, 1)];
  const filters = [
    ['adId', 'pl.ad_id'],
    ['deviceId', 'pl.device_id'],
    ['venueId', 'd.venue_id'],
    ['advertiserId', 'a.advertiser_id'],
    ['campaignId', 'a.campaign_id'],
  ];
  if (p.venueIds?.length) {
    where.push('d.venue_id IN (?)');
    values.push(p.venueIds);
  }
  for (const [param, col] of filters) {
    if (p[param] != null) {
      where.push(`${col} = ?`);
      values.push(p[param]);
    }
  }
  return { where: where.join(' AND '), values };
}

export function buildGroupedQuery(p) {
  const g = GROUPS[p.groupBy];
  if (!g) throw new RangeError(`invalid groupBy ${p.groupBy}`);
  const { where, values } = buildWhere(p);
  const order = p.groupBy === 'day' ? '`key` ASC' : 'plays DESC, `key` ASC';
  return {
    sql: `SELECT ${g.key} AS \`key\`, ${g.label} AS label, COUNT(*) AS plays, COALESCE(SUM(pl.duration_ms), 0) AS \`durationMs\`
${FROM}
WHERE ${where}
GROUP BY \`key\`, label
ORDER BY ${order}`,
    values,
  };
}

/** Keyset-paginated raw rows for CSV export. */
export function buildRawQuery(p, afterId, limit) {
  const { where, values } = buildWhere(p);
  return {
    // camelCase aliases are quoted so PostgreSQL keeps their case.
    sql: `SELECT pl.id, pl.started_at AS \`startedAt\`,
  COALESCE(d.name, CONCAT('Deleted screen #', pl.device_id)) AS device,
  v.name AS venue, a.ref_code AS \`adRef\`, a.title AS ad, adv.name AS advertiser, c.name AS campaign,
  pl.duration_ms AS \`durationMs\`, pl.completed
${FROM}
  LEFT JOIN advertisers adv ON adv.id = a.advertiser_id
  LEFT JOIN campaigns c ON c.id = a.campaign_id
WHERE ${where} AND pl.id > ?
ORDER BY pl.id
LIMIT ?`,
    values: [...values, afterId, limit],
  };
}

export function normalizeRows(rows) {
  return rows.map((r) => ({ key: r.key, label: r.label, plays: Number(r.plays), durationMs: Number(r.durationMs) }));
}

export function totals(rows) {
  return rows.reduce((t, r) => ({ plays: t.plays + r.plays, durationMs: t.durationMs + r.durationMs }), {
    plays: 0,
    durationMs: 0,
  });
}
