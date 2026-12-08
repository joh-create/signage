// Translates the MySQL-flavoured SQL used across the app into PostgreSQL, so one set of queries serves
// both databases (MariaDB locally, PostgreSQL on Render). Only the constructs the app actually uses are
// handled; see test/pgSql.test.js.

/** Tables without an `id` column: INSERTs into them get no `RETURNING id`. */
const NO_ID_TABLES = new Set(['ad_tags', 'schema_migrations', 'stored_files', 'app_settings', 'user_venues', 'device_online_hours']);

/**
 * @param {string} sql   MySQL-style SQL with `?` placeholders
 * @param {any[]} params mysql2-style params: scalars, arrays (expanded for `IN (?)`),
 *                       or arrays of row arrays (expanded for `VALUES ?`)
 * @returns {{ text: string, values: any[] }}
 */
export function toPg(sql, params = []) {
  let s = sql.trimEnd().replace(/;$/, '');

  // `identifier` -> "identifier"
  s = s.replace(/`/g, '"');

  // GROUP_CONCAT(expr [ORDER BY o] [SEPARATOR 'x']) -> string_agg(expr::text, 'x' [ORDER BY o])
  s = s.replace(
    /GROUP_CONCAT\(\s*([^()]+?)(?:\s+ORDER BY\s+([^()]+?))?(?:\s+SEPARATOR\s+'([^']*)')?\s*\)/gi,
    (_, expr, order, sep) => `string_agg((${expr})::text, '${sep ?? ','}'${order ? ` ORDER BY ${order}` : ''})`,
  );

  // DATE_FORMAT(x, '%Y-%m-%d') -> to_char(x, 'YYYY-MM-DD')
  s = s.replace(/DATE_FORMAT\(\s*([^(),]+?)\s*,\s*'%Y-%m-%d'\s*\)/gi, "to_char($1, 'YYYY-MM-DD')");

  // MySQL's default collation makes LIKE case-insensitive.
  s = s.replace(/\bLIKE\b/g, 'ILIKE');

  // DELETE ... LIMIT n (bounded cleanup batches)
  const del = /^\s*DELETE FROM\s+(\w+)\s+WHERE\s+([\s\S]+?)\s+LIMIT\s+(\d+)$/i.exec(s);
  if (del) s = `DELETE FROM ${del[1]} WHERE ctid IN (SELECT ctid FROM ${del[1]} WHERE ${del[2]} LIMIT ${del[3]})`;

  // INSERT IGNORE INTO -> INSERT INTO ... ON CONFLICT DO NOTHING
  let ignore = false;
  s = s.replace(/^(\s*)INSERT\s+IGNORE\s+INTO\b/i, (_, ws) => {
    ignore = true;
    return `${ws}INSERT INTO`;
  });

  // ? placeholders -> $n (outside string literals), expanding arrays like mysql2 does.
  const values = [];
  const ph = (v) => {
    values.push(v);
    return `$${values.length}`;
  };
  let text = '';
  let inString = false;
  let next = 0;
  for (const ch of s) {
    if (ch === "'") inString = !inString;
    if (ch !== '?' || inString) {
      text += ch;
      continue;
    }
    if (next >= params.length) throw new Error(`SQL has more placeholders than parameters: ${sql}`);
    const p = params[next++];
    if (Array.isArray(p) && Array.isArray(p[0])) text += p.map((row) => `(${row.map(ph).join(', ')})`).join(', ');
    else if (Array.isArray(p)) text += p.map(ph).join(', ');
    else text += ph(p);
  }
  if (next !== params.length) throw new Error(`SQL has fewer placeholders than parameters: ${sql}`);

  const ins = /^\s*INSERT\s+INTO\s+"?(\w+)"?/i.exec(text);
  if (ins) {
    if (ignore) text += ' ON CONFLICT DO NOTHING';
    if (!/\bRETURNING\b/i.test(text) && !NO_ID_TABLES.has(ins[1])) text += ' RETURNING id';
  }
  return { text, values };
}

/** Give PostgreSQL errors the MySQL errno values the app checks (duplicate key, foreign keys). */
export function mysqlErrno(err) {
  if (err?.code === '23505') return 1062;
  if (err?.code === '23503') return /^update or delete on table/.test(err.message ?? '') ? 1451 : 1452;
  return undefined;
}
