import express, { Router } from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { config } from './config.js';
import { pool } from './db.js';
import { adminAuth, authAny, clientAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import deviceApi from './routes/device.js';
import venues from './routes/venues.js';
import groups from './routes/groups.js';
import devices, { commandsRouter } from './routes/devices.js';
import ads, { tagsRouter } from './routes/ads.js';
import advertisers from './routes/advertisers.js';
import campaigns from './routes/campaigns.js';
import reports from './routes/reports.js';
import appReleases from './routes/appReleases.js';
import dashboard from './routes/dashboard.js';
import files from './routes/files.js';
import settingsRoutes from './routes/settings.js';
import publicRoutes from './routes/public.js';
import submissionsRoutes from './routes/submissions.js';
import usersRoutes from './routes/users.js';
import clientRoutes from './routes/client.js';
import signupsRoutes, { publicSignupRouter } from './routes/signups.js';
import { submitPageHtml } from './submitPage.js';
import { requestContext } from './lib/requestContext.js';
import { servesFiles } from './storage.js';

const OPENAPI_PATH = fileURLToPath(new URL('../openapi.yaml', import.meta.url));
const PLAYER_DIR = fileURLToPath(new URL('../public/player/', import.meta.url));
// Built dashboard (npm run build in /dashboard). Override with DASHBOARD_DIST.
const DASHBOARD_DIR = process.env.DASHBOARD_DIST || fileURLToPath(new URL('../../dashboard/dist/', import.meta.url));
const NOT_SPA = /^\/(api|files|player|docs|healthz|submit)(\/|$)/;

const DOCS_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>Signage API</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head>
<body><div id="ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/api/v1/openapi.yaml', dom_id: '#ui' });</script>
</body></html>`;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('trust proxy', config.trustProxy);

  app.use(requestContext);
  app.use(cors({ origin: config.corsOrigins.length ? config.corsOrigins : true, maxAge: 600 }));
  // Signed upload/download URLs for STORAGE_DRIVER=local|database (raw bodies, so before the JSON parser).
  if (servesFiles) app.use('/files', files);
  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });
  app.get('/docs', (_req, res) => res.type('html').send(DOCS_HTML));

  // Web player (test on any tablet/browser): same origin as the API, no build step.
  app.get('/player', (req, res, next) => (req.path === '/player' ? res.redirect(301, '/player/') : next()));
  app.use('/player', express.static(PLAYER_DIR, { index: 'index.html', setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

  const api = Router();
  api.get('/openapi.yaml', (_req, res) => res.type('text/yaml').sendFile(OPENAPI_PATH));
  api.use('/auth', authRoutes);
  api.use('/device', deviceApi);
  api.use('/public', publicRoutes); // no auth: the per-screen QR form
  api.use('/public', publicSignupRouter); // no auth: advertiser self-registration

  // Authenticated for any role; each route enforces what admin/manager/agent may do.
  api.use('/submissions', authAny, submissionsRoutes);
  api.use('/users', authAny, usersRoutes);

  // Client portal: advertiser logins, scoped to their own advertiser.
  api.use('/client', clientAuth, clientRoutes);

  // Everything below requires an admin JWT (viewers are read-only).
  api.use(adminAuth);
  api.use('/venues', venues);
  api.use('/groups', groups);
  api.use('/devices', devices);
  api.use('/commands', commandsRouter);
  api.use('/ads', ads);
  api.use('/tags', tagsRouter);
  api.use('/advertisers', advertisers);
  api.use('/campaigns', campaigns);
  api.use('/reports', reports);
  api.use('/app-releases', appReleases);
  api.use('/dashboard', dashboard);
  api.use('/settings', settingsRoutes);
  api.use('/signups', signupsRoutes);

  app.use('/api/v1', api);

  // Public per-screen submission page (the QR destination). Self-contained; no SPA needed.
  app.get('/submit/:token', (_req, res) => res.type('html').set('Cache-Control', 'no-cache').send(submitPageHtml));

  // Single-port mode: serve the built dashboard with SPA fallback when dashboard/dist exists.
  if (existsSync(DASHBOARD_DIR + 'index.html')) {
    app.use(express.static(DASHBOARD_DIR, { index: false }));
    app.get('*', (req, res, next) => {
      if (NOT_SPA.test(req.path) || !req.accepts('html')) return next();
      res.set('Cache-Control', 'no-cache').sendFile(DASHBOARD_DIR + 'index.html');
    });
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
