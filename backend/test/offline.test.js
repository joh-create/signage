import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findNewlyOffline, isBackOnline, offlineMessage, onlineMessage } from '../src/services/offline.js';

const now = new Date('2026-11-30T12:00:00Z');
const ago = (sec) => new Date(now.getTime() - sec * 1000);

test('flags only active, online devices silent past the threshold', () => {
  const devices = [
    { id: 1, status: 'active', online: true, lastSeenAt: ago(301) }, // offline
    { id: 2, status: 'active', online: true, lastSeenAt: ago(299) }, // fine
    { id: 3, status: 'active', online: false, lastSeenAt: ago(9999) }, // already offline
    { id: 4, status: 'disabled', online: true, lastSeenAt: ago(9999) }, // disabled
    { id: 5, status: 'active', online: true, lastSeenAt: null }, // never seen
  ];
  assert.deepEqual(findNewlyOffline(devices, now, 300).map((d) => d.id), [1]);
});

test('back-online detection', () => {
  assert.equal(isBackOnline({ status: 'active', online: false, lastSeenAt: ago(600) }), true);
  assert.equal(isBackOnline({ status: 'active', online: true, lastSeenAt: ago(10) }), false);
  assert.equal(isBackOnline({ status: 'active', online: false, lastSeenAt: null }), false); // first contact
  assert.equal(isBackOnline({ status: 'pending', online: false, lastSeenAt: ago(600) }), false);
});

test('alert messages mention screen and venue', () => {
  const d = { name: 'Front desk', venueName: 'Iron Gym', lastSeenAt: ago(400) };
  assert.match(offlineMessage(d), /Front desk.*Iron Gym.*OFFLINE/);
  assert.match(onlineMessage({ name: 'Front desk', venueName: null }), /Front desk" is back ONLINE/);
});
