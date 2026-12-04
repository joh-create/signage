// Database access for MySQL/MariaDB (local dev) or PostgreSQL (Render), chosen by config.dbClient.
// The app writes MySQL-style SQL; on PostgreSQL it is translated by lib/pgSql.js and results are shaped
// like mysql2's: SELECT -> rows; writes -> { affectedRows, insertId }.
import { config } from './config.js';
import { toPg, mysqlErrno } from './lib/pgSql.js';

export const dialect = config.dbClient;

/** Raw query function: (sql, params) => rows | { affectedRows, insertId } */
let run;
/** Runs fn(q) in a transaction, where q has the same signature as run. */
let inTx;
/** { query(sql), end() } for health checks and shutdown. */
let corePool;

if (dialect === 'postgres') {
  const { default: pg } = await import('pg');
  // timestamps are stored as UTC wall-clock values (TIMESTAMP without time zone), like MySQL DATETIME here.
  pg.defaults.parseInputDatesAsUTC = true;
  pg.types.setTypeParser(1114, (v) => new Date(`${v.replace(' ', 'T')}Z`)); // timestamp -> Date (UTC)
  pg.types.setTypeParser(1082, (v) => v); // date -> 'YYYY-MM-DD' (mysql2 dateStrings: ['DATE'])
  pg.types.setTypeParser(20, (v) => Number(v)); // bigint (COUNT, SUM, BIGINT ids) -> number
  pg.types.setTypeParser(1700, (v) => Number(v)); // numeric (SUM of bigint) -> number

  const { host, port, user, password, database, connectionLimit, ssl } = config.db;
  const pgPool = new pg.Pool({
    // Render gives a DATABASE_URL; otherwise use the DB_* settings (port defaults to 5432 for postgres).
    ...(config.databaseUrl
      ? { connectionString: config.databaseUrl }
      : { host, port: process.env.DB_PORT ? port : 5432, user, password, database }),
    max: connectionLimit,
    ssl, // from DB_SSL / DB_SSL_CA (not needed for Render's internal URL)
  });
  pgPool.on('error', (err) => console.error('[db] idle client error:', err.message));

  const exec = async (client, sql, params) => {
    const { text, values } = toPg(sql, params);
    let res;
    try {
      res = await client.query(text, values);
    } catch (err) {
      err.errno ??= mysqlErrno(err);
      throw err;
    }
    if (res.command === 'SELECT' || (res.command !== 'INSERT' && res.command !== 'UPDATE' && res.command !== 'DELETE')) {
      return res.rows;
    }
    return { affectedRows: res.rowCount ?? 0, insertId: res.rows?.[0]?.id ?? 0 };
  };

  run = (sql, params = []) => exec(pgPool, sql, params);
  inTx = async (fn) => {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn((sql, params = []) => exec(client, sql, params));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };
  corePool = { query: (sql) => pgPool.query(sql), end: () => pgPool.end() };
} else {
  const { default: mysql } = await import('mysql2');
  const mysqlPool = mysql.createPool({
    ...config.db,
    waitForConnections: true,
    timezone: 'Z',
    dateStrings: ['DATE'], // DATE columns come back as 'YYYY-MM-DD'; DATETIME as Date (UTC)
    decimalNumbers: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
  });
  mysqlPool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  const promisePool = mysqlPool.promise();

  run = async (sql, params = []) => (await promisePool.query(sql, params))[0];
  inTx = async (fn) => {
    const conn = await promisePool.getConnection();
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
  };
  corePool = promisePool;
}

export const pool = corePool;

/** Run a query and return rows (or { affectedRows, insertId } for writes). */
export const query = (sql, params = []) => run(sql, params);

/** Return the first row or null. */
export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** Run fn(q) inside a transaction, where q has the same signature as query(). */
export const tx = (fn) => inTx(fn);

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
