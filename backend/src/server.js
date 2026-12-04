import { config } from './config.js';
import { pool } from './db.js';
import { createApp } from './app.js';
import { startMaintenance } from './jobs/maintenance.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`[server] listening on :${config.port} (${config.env})`);
});
const stopJobs = startMaintenance();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, shutting down`);
  stopJobs();
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => console.error('[server] unhandled rejection', err));
