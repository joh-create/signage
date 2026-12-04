// Global player settings: exit PIN, auto-update, sync timings. See data/appSettings.js.
import { Router } from 'express';
import { z } from 'zod';
import { ah, parse } from '../lib/http.js';
import { getAppSettings, saveAppSettings, latestRelease } from '../data/appSettings.js';

const r = Router();

async function current() {
  const s = await getAppSettings();
  const rel = await latestRelease();
  return {
    exitPinSet: !!s.exitPinHash,
    autoUpdate: s.autoUpdate,
    heartbeatSec: s.heartbeatSec,
    commandPollSec: s.commandPollSec,
    manifestPollSec: s.manifestPollSec,
    latestRelease: rel ? { id: rel.id, versionCode: rel.version_code, versionName: rel.version_name } : null,
  };
}

const schema = z
  .object({
    exitPin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4–8 digits').nullable(),
    autoUpdate: z.boolean(),
    heartbeatSec: z.number().int().min(30).max(3600),
    commandPollSec: z.number().int().min(10).max(600),
    manifestPollSec: z.number().int().min(30).max(3600),
  })
  .partial();

r.get('/', ah(async (_req, res) => res.json(await current())));

r.put(
  '/',
  ah(async (req, res) => {
    await saveAppSettings(parse(schema, req.body));
    res.json(await current());
  }),
);

export default r;
