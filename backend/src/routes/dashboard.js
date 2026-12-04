import { Router } from 'express';
import { one } from '../db.js';
import { ah } from '../lib/http.js';

const r = Router();

r.get(
  '/summary',
  ah(async (_req, res) => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const [devices, plays, ads] = await Promise.all([
      one(`SELECT COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN status = 'active' AND online = 1 THEN 1 ELSE 0 END), 0) AS online,
             COALESCE(SUM(CASE WHEN status = 'active' AND online = 0 THEN 1 ELSE 0 END), 0) AS offline,
             COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending
           FROM devices`),
      one('SELECT COUNT(*) AS n FROM play_logs WHERE started_at >= ?', [today]),
      one("SELECT COUNT(*) AS n FROM ads WHERE status = 'ready'"),
    ]);
    res.json({
      devices: {
        total: Number(devices.total),
        online: Number(devices.online),
        offline: Number(devices.offline),
        pending: Number(devices.pending),
      },
      playsToday: Number(plays.n),
      adsReady: Number(ads.n),
    });
  }),
);

export default r;
