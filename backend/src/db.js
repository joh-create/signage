import mysql from 'mysql2';
import { config } from './config.js';

const corePool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  timezone: 'Z',
  dateStrings: ['DATE'], // DATE columns come back as 'YYYY-MM-DD'; DATETIME as Date (UTC)
  decimalNumbers: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
});
corePool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

export const pool = corePool.promise();

/** Run a query and return rows (or the OkPacket for writes). */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Return the first row or null. */
export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** Run fn(q) inside a transaction, where q has the same signature as query(). */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(async (sql, params = []) => (await conn.query(sql, params))[0]);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

/** UPDATE `table` SET ... WHERE id = ?; undefined fields are skipped. Returns affectedRows. */
export async function updateById(table, id, fields, q = query) {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (!entries.length) return 0;
  const set = entries.map(([k]) => `\`${k}\` = ?`).join(', ');
  const res = await q(`UPDATE \`${table}\` SET ${set} WHERE id = ?`, [...entries.map(([, v]) => v), id]);
  return res.affectedRows;
}

/** Placeholder-safe "IN (?)" helper: returns [-1] for empty arrays so SQL stays valid. */
export const inList = (arr) => (arr.length ? arr : [-1]);
