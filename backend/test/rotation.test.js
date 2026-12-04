import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nowParts, isActive, buildLoop, currentLoop } from '../public/player/rotation.js';
import { daysToMask, maskToDays, timeToDb, timeFromDb } from '../src/services/runRules.js';

// 2026-11-30 is a Monday.
const at = (date, day, hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return { date, day, minutes: h * 60 + m };
};
const ad = (adId, extra = {}) => ({ adId, priority: 5, playsPerLoop: 1, days: [1, 2, 3, 4, 5, 6, 7], startTime: null, endTime: null, startDate: null, endDate: null, ...extra });
const ids = (loop) => loop.map((a) => a.adId);

test('nowParts uses the timezone', () => {
  const instant = new Date('2026-11-30T20:15:00Z'); // Mon 20:15 UTC
  assert.deepEqual(nowParts(instant, 'UTC'), { date: '2026-11-30', day: 1, minutes: 20 * 60 + 15 });
  assert.deepEqual(nowParts(instant, 'Asia/Kolkata'), { date: '2026-12-01', day: 2, minutes: 1 * 60 + 45 });
  assert.deepEqual(nowParts(instant, 'Not/AZone'), nowParts(instant, 'UTC'));
  assert.equal(nowParts(new Date('2026-11-30T00:05:00Z'), 'UTC').minutes, 5); // midnight is 0, not 24
});

test('all-day ads follow days of week', () => {
  const weekdays = ad(1, { days: [1, 2, 3, 4, 5] });
  assert.equal(isActive(weekdays, at('2026-11-30', 1, '12:00')), true);
  assert.equal(isActive(weekdays, at('2026-12-05', 6, '12:00')), false);
  assert.equal(isActive(ad(1, { days: [] }), at('2026-12-05', 6, '12:00')), true); // empty = every day
  assert.equal(isActive(ad(1, { startTime: '08:00', endTime: '08:00', days: [1] }), at('2026-11-30', 1, '23:59')), true);
});

test('same-day time window is start-inclusive, end-exclusive', () => {
  const morning = ad(1, { startTime: '06:00', endTime: '10:00', days: [1] });
  assert.equal(isActive(morning, at('2026-11-30', 1, '05:59')), false);
  assert.equal(isActive(morning, at('2026-11-30', 1, '06:00')), true);
  assert.equal(isActive(morning, at('2026-11-30', 1, '09:59')), true);
  assert.equal(isActive(morning, at('2026-11-30', 1, '10:00')), false);
  assert.equal(isActive(morning, at('2026-12-01', 2, '07:00')), false);
});

test('window crossing midnight belongs to the starting day', () => {
  const late = ad(1, { startTime: '22:00', endTime: '02:00', days: [5] }); // Friday night
  assert.equal(isActive(late, at('2026-12-04', 5, '23:00')), true); // Fri 23:00
  assert.equal(isActive(late, at('2026-12-05', 6, '01:30')), true); // Sat 01:30 (Fri's window)
  assert.equal(isActive(late, at('2026-12-05', 6, '02:00')), false);
  assert.equal(isActive(late, at('2026-12-05', 6, '23:00')), false); // Sat night not selected
  assert.equal(isActive(late, at('2026-12-04', 5, '01:00')), false); // Thu's window not selected
});

test('Sunday window wraps into Monday morning', () => {
  const sunday = ad(1, { startTime: '22:00', endTime: '02:00', days: [7] });
  assert.equal(isActive(sunday, at('2026-11-30', 1, '01:00')), true); // Mon 01:00 ← Sun 22:00
  assert.equal(isActive(sunday, at('2026-12-01', 2, '01:00')), false);
});

test('date range is inclusive', () => {
  const dec = ad(1, { startDate: '2026-12-01', endDate: '2026-12-31' });
  assert.equal(isActive(dec, at('2026-11-30', 1, '12:00')), false);
  assert.equal(isActive(dec, at('2026-12-01', 2, '00:00')), true);
  assert.equal(isActive(dec, at('2026-12-31', 4, '23:59')), true);
  assert.equal(isActive(dec, at('2027-01-01', 5, '00:00')), false);
});

test('playsPerLoop repeats an ad, spread evenly', () => {
  const loop = buildLoop([ad(1, { playsPerLoop: 3 }), ad(2), ad(3)]);
  assert.equal(loop.length, 5);
  assert.equal(ids(loop).filter((x) => x === 1).length, 3);
  // 3 of 5 can't avoid touching across the wrap, but must not repeat inside the loop.
  assert.deepEqual(ids(loop), [1, 2, 1, 3, 1]);
});

test('higher priority plays first within a round', () => {
  assert.deepEqual(ids(buildLoop([ad(1, { priority: 2 }), ad(2, { priority: 9 }), ad(3, { priority: 5 })])), [2, 3, 1]);
  assert.deepEqual(ids(buildLoop([ad(2), ad(1)])), [1, 2]); // tie → lower id first
});

test('no back-to-back repeats when avoidable', () => {
  const loop = buildLoop([ad(1, { playsPerLoop: 4, priority: 10 }), ad(2, { playsPerLoop: 2 }), ad(3, { playsPerLoop: 2 })]);
  assert.equal(loop.length, 8);
  for (let i = 0; i < loop.length; i++) {
    assert.notEqual(loop[i].adId, loop[(i + 1) % loop.length].adId, `back-to-back at ${i}: ${ids(loop)}`);
  }
});

test('single ad loops alone; empty input gives empty loop', () => {
  assert.deepEqual(ids(buildLoop([ad(7, { playsPerLoop: 2 })])), [7, 7]);
  assert.deepEqual(buildLoop([]), []);
});

test('out-of-range values are clamped', () => {
  assert.equal(buildLoop([ad(1, { playsPerLoop: 50 })]).length, 10);
  assert.equal(buildLoop([ad(1, { playsPerLoop: 0 })]).length, 1);
});

test('currentLoop filters by activity and playability', () => {
  const ads = [ad(1), ad(2, { startTime: '06:00', endTime: '10:00' }), ad(3)];
  const date = new Date('2026-11-30T12:00:00Z');
  assert.deepEqual(ids(currentLoop(ads, { date, timeZone: 'UTC' })), [1, 3]);
  assert.deepEqual(ids(currentLoop(ads, { date, timeZone: 'UTC', isPlayable: (a) => a.adId !== 3 })), [1]);
});

test('days mask and time conversions (backend storage helpers)', () => {
  assert.equal(daysToMask([1, 2, 3, 4, 5]), 0b0011111);
  assert.equal(daysToMask([1, 2, 3, 4, 5, 6, 7]), 127);
  assert.deepEqual(maskToDays(daysToMask([6, 7, 6])), [6, 7]);
  assert.throws(() => daysToMask([8]), RangeError);
  assert.equal(timeToDb('07:30'), '07:30:00');
  assert.equal(timeFromDb('22:05:00'), '22:05');
  assert.equal(timeFromDb(null), null);
});
