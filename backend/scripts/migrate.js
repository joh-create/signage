// Applies migrations/*.sql in filename order, once each. Usage: npm run migrate
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { config } from '../src/config.js';

const dir = fileURLToPath(new URL('../migrations/', import.meta.url));

async function connectWithRetry(attempts = 30) {
  for (let i = 1; ; i++) {
    try {
      return await mysql.createConnection({ ...config.db, multipleStatements: true, timezone: 'Z' });
    } catch (err) {
      if (i >= attempts) throw err;
      console.log(`[migrate] waiting for database (${err.code ?? err.message})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

const conn = await connectWithRetry();
try {
  await conn.query("SET time_zone = '+00:00'");
  await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB`);
  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    console.log(`[migrate] applying ${file}`);
    await conn.query(await readFile(dir + file, 'utf8'));
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
  }
  console.log('[migrate] up to date');
} finally {
  await conn.end();
}
