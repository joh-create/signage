import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { ah, parse, badRequest } from '../lib/http.js';
import * as v from '../lib/validators.js';
import { GROUP_BY, buildGroupedQuery, buildRawQuery, normalizeRows, totals } from '../services/reports.js';
import { csvRow } from '../services/csv.js';
import { screenVenueIds } from '../lib/scope.js';


const schema = z.object({
  from: v.dateStr,
  to: v.dateStr,
  groupBy: z.enum(GROUP_BY).optional(),
  adId: v.qId,
  deviceId: v.qId,
  venueId: v.qId,
  advertiserId: v.qId,
  campaignId: v.qId,
});


async function grouped(p) {
  const { sql, values } = buildGroupedQuery(p);
  const rows = normalizeRows(await query(sql, values));
  return { rows, totals: totals(rows) };
}

/**
 * Proof-of-play routes. `scope(req)` returns filters that override the query string: the client
 * portal pins advertiserId to the signed-in client's advertiser.
 */
export function reportsRouter(scope = () => ({})) {
  const r = Router();

  const parseQuery = async (req) => {
    const p = { ...parse(schema, req.query), ...scope(req) };
    const venueIds = await screenVenueIds(req.user);
    if (venueIds) p.venueIds = venueIds;
    if (p.from > p.to) throw badRequest('from must be on or before to');
    return p;
  };

  r.get(
    '/plays',
    ah(async (req, res) => {
      const p = await parseQuery(req);
      res.json(await grouped({ ...p, groupBy: p.groupBy ?? 'day' }));
    }),
  );

  r.get(
    '/plays.csv',
    ah(async (req, res) => {
      const p = await parseQuery(req);
      const filename = `plays_${p.from}_${p.to}${p.groupBy ? `_by-${p.groupBy}` : ''}.csv`;
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="${filename}"`);

      if (p.groupBy) {
        const { rows } = await grouped(p);
        res.write(csvRow([p.groupBy, 'label', 'plays', 'durationMs']));
        for (const row of rows) res.write(csvRow([row.key, row.label, row.plays, row.durationMs]));
        return res.end();
      }

      // Raw export, streamed in keyset-paginated chunks to keep memory flat.
      res.write(csvRow(['startedAt', 'device', 'venue', 'adRef', 'ad', 'advertiser', 'campaign', 'durationMs', 'completed']));
      let afterId = 0;
      for (;;) {
        const { sql, values } = buildRawQuery(p, afterId, 5000);
        const rows = await query(sql, values);
        for (const row of rows) {
          res.write(
            csvRow([row.startedAt, row.device, row.venue, row.adRef, row.ad, row.advertiser, row.campaign, row.durationMs, !!row.completed]),
          );
        }
        if (rows.length < 5000) break;
        afterId = rows[rows.length - 1].id;
      }
      res.end();
    }),
  );

  return r;
}

export default reportsRouter();
