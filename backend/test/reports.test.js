import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWhere, buildGroupedQuery, buildRawQuery, normalizeRows, totals, addDays } from '../src/services/reports.js';
import { csvCell, csvRow, toCsv } from '../src/services/csv.js';

test('date range is inclusive of `to` (UTC)', () => {
  const { where, values } = buildWhere({ from: '2026-11-01', to: '2026-11-30' });
  assert.equal(where, 'pl.started_at >= ? AND pl.started_at < ?');
  assert.equal(values[0].toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(values[1].toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(addDays('2026-12-31', 1).toISOString(), '2027-01-01T00:00:00.000Z');
});

test('filters become parameterised conditions', () => {
  const { where, values } = buildWhere({ from: '2026-11-01', to: '2026-11-02', adId: 3, venueId: 7, campaignId: 2 });
  assert.match(where, /pl\.ad_id = \?/);
  assert.match(where, /d\.venue_id = \?/);
  assert.match(where, /a\.campaign_id = \?/);
  assert.deepEqual(values.slice(2), [3, 7, 2]);
});

test('grouped query per groupBy', () => {
  for (const groupBy of ['ad', 'device', 'venue', 'day']) {
    const { sql } = buildGroupedQuery({ from: '2026-11-01', to: '2026-11-02', groupBy });
    assert.match(sql, /GROUP BY `key`, label/);
    assert.match(sql, groupBy === 'day' ? /ORDER BY `key` ASC/ : /ORDER BY plays DESC/);
  }
  assert.throws(() => buildGroupedQuery({ from: '2026-11-01', to: '2026-11-02', groupBy: 'x' }), RangeError);
});

test('raw query paginates by id', () => {
  const { sql, values } = buildRawQuery({ from: '2026-11-01', to: '2026-11-02' }, 42, 5000);
  assert.match(sql, /pl\.id > \?/);
  assert.deepEqual(values.slice(-2), [42, 5000]);
});

test('normalizes and totals rows', () => {
  const rows = normalizeRows([
    { key: 1, label: 'A', plays: '3', durationMs: '30000' },
    { key: 2, label: 'B', plays: 2, durationMs: 1000 },
  ]);
  assert.deepEqual(totals(rows), { plays: 5, durationMs: 31000 });
  assert.deepEqual(totals([]), { plays: 0, durationMs: 0 });
});

test('csv escaping', () => {
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(5), '5');
  assert.equal(csvCell(true), 'true');
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)"); // formula injection guard
  assert.equal(csvCell(new Date('2026-01-01T00:00:00Z')), '2026-01-01T00:00:00.000Z');
  assert.equal(csvRow(['a', 1, null]), 'a,1,\r\n');
  assert.equal(toCsv(['h1', 'h2'], [['x', 'y']]), 'h1,h2\r\nx,y\r\n');
});
