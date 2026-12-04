import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildManifest, finalizeManifest, effectiveDates } from '../src/services/manifest.js';
import { isAdLive, dateInTz } from '../src/services/campaigns.js';

const settings = { heartbeatSec: 120, commandPollSec: 30, manifestPollSec: 300 };

const ad = (id, extra = {}) => ({
  id,
  title: `Ad ${id}`,
  type: 'image',
  mimeType: 'image/jpeg',
  sha256: 'a'.repeat(64),
  sizeBytes: 1000,
  s3Key: `ads/${id}.jpg`,
  durationMs: null,
  defaultDurationMs: 10000,
  status: 'ready',
  active: true,
  priority: 5,
  playsPerLoop: 1,
  daysMask: 127,
  startTime: null,
  endTime: null,
  runStartDate: null,
  runEndDate: null,
  campaignId: null,
  ...extra,
});

const input = (ads) => ({ timezone: 'Asia/Kolkata', today: '2026-11-30', settings, ads });

test('maps ads with run rules and durations, sorted by id', () => {
  const { body, mediaKeys } = buildManifest(
    input([
      ad(11, { type: 'video', mimeType: 'video/mp4', durationMs: 15000, priority: 9, playsPerLoop: 3 }),
      ad(10, { daysMask: 0b11111, startTime: '06:00', endTime: '10:00' }),
    ]),
  );
  assert.deepEqual(body.ads.map((a) => a.adId), [10, 11]);
  assert.deepEqual(body.ads[0], {
    adId: 10,
    title: 'Ad 10',
    type: 'image',
    mimeType: 'image/jpeg',
    sha256: 'a'.repeat(64),
    sizeBytes: 1000,
    durationMs: 10000,
    priority: 5,
    playsPerLoop: 1,
    days: [1, 2, 3, 4, 5],
    startTime: '06:00',
    endTime: '10:00',
    startDate: null,
    endDate: null,
  });
  assert.equal(body.ads[1].durationMs, 15000);
  assert.equal(body.ads[1].priority, 9);
  assert.equal(body.ads[1].playsPerLoop, 3);
  assert.deepEqual(mediaKeys, [
    { adId: 10, key: 'ads/10.jpg' },
    { adId: 11, key: 'ads/11.jpg' },
  ]);
  assert.ok(body.ads.every((a) => !('url' in a) && !('s3Key' in a)));
});

test('excludes paused, non-ready, unhashed, ended and paused-campaign ads', () => {
  const { body } = buildManifest(
    input([
      ad(1, { active: false }),
      ad(2, { status: 'uploading' }),
      ad(3, { sha256: null }),
      ad(4, { runEndDate: '2026-11-29' }),
      ad(5, { campaignId: 1, campaignStatus: 'paused', campaignEndDate: '2027-01-01' }),
      ad(6, { campaignId: 1, campaignStatus: 'active', campaignEndDate: '2026-11-29' }),
      ad(7, { runStartDate: '2026-12-01', runEndDate: '2026-12-31' }), // future: shipped so screens pre-cache
    ]),
  );
  assert.deepEqual(body.ads.map((a) => a.adId), [7]);
  assert.equal(body.ads[0].startDate, '2026-12-01');
});

test('campaign dates intersect run dates', () => {
  const c = { campaignId: 2, campaignStatus: 'active', campaignStartDate: '2026-12-01', campaignEndDate: '2026-12-31' };
  assert.deepEqual(effectiveDates(ad(1, c)), { startDate: '2026-12-01', endDate: '2026-12-31' });
  assert.deepEqual(effectiveDates(ad(1, { ...c, runStartDate: '2026-12-10', runEndDate: '2027-02-01' })), {
    startDate: '2026-12-10',
    endDate: '2026-12-31',
  });
  assert.equal(effectiveDates(ad(1, { ...c, runEndDate: '2026-11-15' })), null);
  assert.deepEqual(effectiveDates(ad(1, { runStartDate: '2026-12-10' })), { startDate: '2026-12-10', endDate: null });
  const { body } = buildManifest(input([ad(9, { ...c, runEndDate: '2026-11-15' })]));
  assert.equal(body.ads.length, 0);
});

test('version is stable regardless of input order and changes with run rules', () => {
  const a = buildManifest(input([ad(1), ad(2)]));
  assert.equal(buildManifest(input([ad(2), ad(1)])).version, a.version);
  assert.notEqual(buildManifest(input([ad(1), ad(2, { priority: 6 })])).version, a.version);
  assert.notEqual(buildManifest(input([ad(1), ad(2, { playsPerLoop: 2 })])).version, a.version);
});

test('finalize attaches urls without changing the version', () => {
  const built = buildManifest(input([ad(10)]));
  const urls = new Map(built.mediaKeys.map((m) => [m.adId, `https://cdn/${m.key}`]));
  const m = finalizeManifest(built, urls, new Date('2026-11-30T00:00:00Z'));
  assert.equal(m.version, built.version);
  assert.equal(m.generatedAt, '2026-11-30T00:00:00.000Z');
  assert.equal(m.ads[0].url, 'https://cdn/ads/10.jpg');
  assert.equal(m.timezone, 'Asia/Kolkata');
  assert.deepEqual(m.settings, settings);
});

test('isAdLive / dateInTz', () => {
  assert.equal(isAdLive(ad(1), '2026-01-01'), true);
  assert.equal(isAdLive(ad(1, { campaignId: 3, campaignStatus: 'active', campaignEndDate: '2026-01-01' }), '2026-01-01'), true);
  assert.equal(isAdLive(ad(1, { campaignId: 3, campaignStatus: 'ended', campaignEndDate: '2027-01-01' }), '2026-01-01'), false);
  const instant = new Date('2026-11-30T20:00:00Z');
  assert.equal(dateInTz(instant, 'UTC'), '2026-11-30');
  assert.equal(dateInTz(instant, 'Asia/Kolkata'), '2026-12-01');
  assert.equal(dateInTz(instant, 'Not/AZone'), '2026-11-30');
});
