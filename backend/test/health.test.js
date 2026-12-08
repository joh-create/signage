import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHealth, healthLevel } from '../src/services/health.js';
import { normalizeWifi } from '../src/services/commands.js';

const good = { status: 'active', online: true, onlinePct24h: 100, freeStoragePct: 60, wifiRssi: -50, lastError: null, uptimeSec: 86400 };

test('a healthy screen scores 100', () => {
  const h = computeHealth(good);
  assert.equal(h.score, 100);
  assert.equal(h.level, 'good');
});

test('offline screen is poor even if it was reachable earlier', () => {
  const h = computeHealth({ ...good, online: false });
  assert.ok(h.score < 55, `score ${h.score}`);
  assert.equal(h.level, 'poor');
});

test('low storage, weak signal and an error pull the score down', () => {
  const h = computeHealth({ ...good, freeStoragePct: 3, wifiRssi: -85, lastError: 'x' });
  assert.ok(h.score < 80);
  assert.deepEqual(h.factors.map((f) => f.key), ['connectivity', 'storage', 'signal', 'errors', 'stability']);
});

test('unknown inputs give partial credit, not zero', () => {
  const h = computeHealth({ status: 'active', online: true, onlinePct24h: null, freeStoragePct: null, wifiRssi: null, lastError: null, uptimeSec: null });
  assert.ok(h.score > 0);
});

test('level thresholds', () => {
  assert.equal(healthLevel(80), 'good');
  assert.equal(healthLevel(79), 'fair');
  assert.equal(healthLevel(54), 'poor');
});

test('normalizeWifi validates name and password', () => {
  assert.deepEqual(normalizeWifi({ ssid: ' Cafe ', password: 'secret123', hidden: true }).value, { ssid: 'Cafe', password: 'secret123', hidden: true });
  assert.ok(normalizeWifi({ ssid: '' }).error);
  assert.ok(normalizeWifi({ ssid: 'a', password: 'short' }).error);
  assert.deepEqual(normalizeWifi({ ssid: 'Open' }).value, { ssid: 'Open', password: '', hidden: false });
});
