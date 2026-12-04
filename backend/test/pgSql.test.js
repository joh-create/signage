import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPg, mysqlErrno } from '../src/lib/pgSql.js';
import { AD_SELECT } from '../src/mappers.js';
import { buildGroupedQuery, buildRawQuery } from '../src/services/reports.js';

test('placeholders become $n, skipping string literals', () => {
  const { text, values } = toPg("SELECT * FROM t WHERE a = ? AND b = '?' AND c = ?", [1, 2]);
  assert.equal(text, "SELECT * FROM t WHERE a = $1 AND b = '?' AND c = $2");
  assert.deepEqual(values, [1, 2]);
});

test('arrays expand for IN (?), like mysql2', () => {
  const { text, values } = toPg("UPDATE commands SET status = 'sent', sent_at = ? WHERE id IN (?) AND status IN ('pending','sent')", [
    'now',
    [4, 5, 6],
  ]);
  assert.equal(text, "UPDATE commands SET status = 'sent', sent_at = $1 WHERE id IN ($2, $3, $4) AND status IN ('pending','sent')");
  assert.deepEqual(values, ['now', 4, 5, 6]);
});

test('row arrays expand for VALUES ?, and INSERT returns the new id', () => {
  const { text, values } = toPg('INSERT INTO ad_targets (ad_id, group_id, device_id) VALUES ?', [[[1, 2, null], [1, null, 9]]]);
  assert.equal(text, 'INSERT INTO ad_targets (ad_id, group_id, device_id) VALUES ($1, $2, $3), ($4, $5, $6) RETURNING id');
  assert.deepEqual(values, [1, 2, null, 1, null, 9]);
});

test('INSERT into tables without id gets no RETURNING', () => {
  assert.equal(toPg('INSERT INTO ad_tags (ad_id, tag_id) VALUES ?', [[[1, 2]]]).text, 'INSERT INTO ad_tags (ad_id, tag_id) VALUES ($1, $2)');
  assert.equal(
    toPg('INSERT INTO stored_files (file_key, content_type, size_bytes, content) VALUES (?, ?, ?, ?)', ['k', 't', 1, Buffer.from('x')]).text,
    'INSERT INTO stored_files (file_key, content_type, size_bytes, content) VALUES ($1, $2, $3, $4)',
  );
});

test('INSERT IGNORE -> ON CONFLICT DO NOTHING', () => {
  assert.equal(
    toPg('INSERT IGNORE INTO tags (name) VALUES ?', [[['a'], ['b']]]).text,
    'INSERT INTO tags (name) VALUES ($1), ($2) ON CONFLICT DO NOTHING RETURNING id',
  );
  assert.match(
    toPg('INSERT IGNORE INTO play_logs (device_id, ad_id, client_log_id, started_at, duration_ms, completed) VALUES ?', [
      [[1, 2, 'x', 'd', 5, 1]],
    ]).text,
    /^INSERT INTO play_logs .* VALUES \(\$1, \$2, \$3, \$4, \$5, \$6\) ON CONFLICT DO NOTHING RETURNING id$/,
  );
});

test('backtick identifiers become double quotes (updateById, markSeen, report aliases)', () => {
  assert.equal(toPg('UPDATE `ads` SET `title` = ? WHERE id = ?', ['x', 1]).text, 'UPDATE "ads" SET "title" = $1 WHERE id = $2');
});

test('DELETE ... LIMIT n uses a ctid subquery', () => {
  const { text, values } = toPg('DELETE FROM heartbeats WHERE received_at < ? LIMIT 10000', ['d']);
  assert.equal(text, 'DELETE FROM heartbeats WHERE ctid IN (SELECT ctid FROM heartbeats WHERE received_at < $1 LIMIT 10000)');
  assert.deepEqual(values, ['d']);
  const multi = toPg(
    `DELETE FROM devices WHERE status = 'pending' AND token_hash IS NULL AND claimed_at IS NULL
       AND pairing_expires_at < ? LIMIT 1000`,
    ['d'],
  ).text;
  assert.match(multi, /^DELETE FROM devices WHERE ctid IN \(SELECT ctid FROM devices WHERE status = 'pending'[\s\S]*< \$1 LIMIT 1000\)$/);
});

test('GROUP_CONCAT -> string_agg in the ad listing query', () => {
  const { text } = toPg(`${AD_SELECT} WHERE a.id = ?`, [1]);
  assert.doesNotMatch(text, /GROUP_CONCAT|SEPARATOR/);
  assert.match(text, /string_agg\(\(t\.name\)::text, ',' ORDER BY t\.name\)/);
  assert.match(text, /string_agg\(\(x\.group_id\)::text, ',' ORDER BY x\.group_id\)/);
  assert.match(text, /string_agg\(\(x\.device_id\)::text, ',' ORDER BY x\.device_id\)/);
  assert.equal(toPg('SELECT GROUP_CONCAT(group_id) AS g FROM t').text, "SELECT string_agg((group_id)::text, ',') AS g FROM t");
});

test('LIKE is case-insensitive like MySQL', () => {
  assert.equal(toPg('SELECT 1 FROM devices d WHERE d.name LIKE ?', ['%x%']).text, 'SELECT 1 FROM devices d WHERE d.name ILIKE $1');
});

test('report queries translate (day grouping, camelCase aliases)', () => {
  const day = buildGroupedQuery({ from: '2026-11-01', to: '2026-11-02', groupBy: 'day' });
  const { text } = toPg(day.sql, day.values);
  assert.match(text, /to_char\(pl\.started_at, 'YYYY-MM-DD'\) AS "key"/);
  assert.match(text, /AS "durationMs"/);
  assert.match(text, /GROUP BY "key", label/);
  const raw = buildRawQuery({ from: '2026-11-01', to: '2026-11-02' }, 0, 10);
  const r = toPg(raw.sql, raw.values);
  assert.match(r.text, /AS "startedAt"/);
  assert.match(r.text, /pl\.id > \$3\nORDER BY pl\.id\nLIMIT \$4$/);
});

test('placeholder / parameter count mismatches throw', () => {
  assert.throws(() => toPg('SELECT ?', []), /more placeholders/);
  assert.throws(() => toPg('SELECT 1', [1]), /fewer placeholders/);
});

test('PostgreSQL errors map to the MySQL errno values the app checks', () => {
  assert.equal(mysqlErrno({ code: '23505' }), 1062);
  assert.equal(mysqlErrno({ code: '23503', message: 'update or delete on table "venues" violates foreign key constraint' }), 1451);
  assert.equal(mysqlErrno({ code: '23503', message: 'insert or update on table "devices" violates foreign key constraint' }), 1452);
  assert.equal(mysqlErrno({ code: '42P01' }), undefined);
});
