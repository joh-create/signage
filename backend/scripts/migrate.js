// Applies migrations in filename order, once each. Usage: npm run migrate
// MySQL/MariaDB: migrations/*.sql. PostgreSQL: migrations-pg/*.sql (same end state, native syntax).
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';

const isPg = config.dbClient === 'postgres';
const dir = fileURLToPath(new URL(isPg ? '../migrations-pg/' : '../migrations/', import.meta.url));

/** Minimal connection wrapper: exec(sql) for multi-statement files, query(sql, params) -> rows. */
async function connect() {
  if (isPg) {
    const { default: pg } = await import('pg');
    const { host, port, user, password, database, ssl } = config.db;
    const client = new pg.Client(
      config.databaseUrl
        ? { connectionString: config.databaseUrl, ssl }
        : { host, port: process.env.DB_PORT ? port : 5432, user, password, database, ssl },
    );
    await client.connect();
    return {
      exec: (sql) => client.query(sql),
      query: async (sql, params) => (await client.query(sql, params)).rows,
      end: () => client.end(),
      createTable: `CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'))`,
      insert: 'INSERT INTO schema_migrations (name) VALUES ($1)',
    };
  }
  const { default: mysql } = await import('mysql2/promise');
  const conn = await mysql.createConnection({ ...config.db, multipleStatements: true, timezone: 'Z' });
  await conn.query("SET time_zone = '+00:00'");
  // MariaDB (e.g. XAMPP) has no MySQL 8 utf8mb4_0900_* collations: fall back to utf8mb4_unicode_ci.
  const [[{ v }]] = await conn.query('SELECT VERSION() AS v');
  const isMaria = /mariadb/i.test(v);
  return {
    exec: (sql) => conn.query(isMaria ? sql.replace(/utf8mb4_0900_ai_ci/g, 'utf8mb4_unicode_ci') : sql),
    query: async (sql, params) => (await conn.query(sql, params))[0],
    end: () => conn.end(),
    createTable: `CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB`,
    insert: 'INSERT INTO schema_migrations (name) VALUES (?)',
  };
}

async function connectWithRetry(attempts = 30) {
  for (let i = 1; ; i++) {
    try {
      return await connect();
    } catch (err) {
      if (i >= attempts) throw err;
      console.log(`[migrate] waiting for database (${err.code ?? err.message})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

const db = await connectWithRetry();
try {
  await db.exec(db.createTable);
  const applied = new Set((await db.query('SELECT name FROM schema_migrations', [])).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    console.log(`[migrate] applying ${file}`);
    const sql = await readFile(dir + file, 'utf8');
    if (isPg) {
      // DDL is transactional in PostgreSQL: a failed file leaves nothing half-applied.
      await db.exec('BEGIN');
      try {
        await db.exec(sql);
        await db.query(db.insert, [file]);
        await db.exec('COMMIT');
      } catch (err) {
        await db.exec('ROLLBACK').catch(() => {});
        throw err;
      }
    } else {
      await db.exec(sql);
      await db.query(db.insert, [file]);
    }
  }
  console.log('[migrate] up to date');
} finally {
  await db.end();
}
