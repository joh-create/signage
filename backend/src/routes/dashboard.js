import { Router } from 'express';
import { one } from '../db.js';
import { ah } from '../lib/http.js';
import { screenVenueIds, AD_IN_VENUES_SQL } from '../lib/scope.js';

const r = Router();

r.get(
  '/summary',
  ah(async (req, res) => {
    const scope = await screenVenueIds(req.user);
    const dev = scope ? ' WHERE venue_id IN (?)' : '';
    const dv = scope ? [scope] : [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const [devices, plays, ads] = await Promise.all([
      one(`SELECT COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN status = 'active' AND online = 1 THEN 1 ELSE 0 END), 0) AS online,
             COALESCE(SUM(CASE WHEN status = 'active' AND online = 0 THEN 1 ELSE 0 END), 0) AS offline,
             COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending
           FROM devices${dev}`, dv),
      scope
        ? one('SELECT COUNT(*) AS n FROM play_logs pl JOIN devices d ON d.id = pl.device_id WHERE pl.started_at >= ? AND d.venue_id IN (?)', [today, scope])
        : one('SELECT COUNT(*) AS n FROM play_logs WHERE started_at >= ?', [today]),
      scope
        ? one(`SELECT COUNT(*) AS n FROM ads a WHERE a.status = 'ready' AND ${AD_IN_VENUES_SQL}`, [scope, scope, scope])
        : one("SELECT COUNT(*) AS n FROM ads WHERE status = 'ready'"),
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
