import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandAction, REDELIVER_AFTER_MS, EXPIRE_AFTER_MS } from '../src/services/commands.js';

const now = new Date('2026-11-30T12:00:00Z');
const ago = (ms) => new Date(now.getTime() - ms);

test('pending commands are delivered', () => {
  assert.equal(commandAction({ status: 'pending', createdAt: ago(1000) }, now), 'deliver');
});

test('sent commands wait, then are redelivered after the timeout', () => {
  assert.equal(commandAction({ status: 'sent', createdAt: ago(60_000), sentAt: ago(60_000) }, now), 'wait');
  assert.equal(
    commandAction({ status: 'sent', createdAt: ago(REDELIVER_AFTER_MS + 5000), sentAt: ago(REDELIVER_AFTER_MS + 1) }, now),
    'deliver',
  );
});

test('old pending/sent commands expire', () => {
  assert.equal(commandAction({ status: 'pending', createdAt: ago(EXPIRE_AFTER_MS + 1) }, now), 'expire');
  assert.equal(commandAction({ status: 'sent', createdAt: ago(EXPIRE_AFTER_MS + 1), sentAt: ago(1000) }, now), 'expire');
});

test('finished commands are left alone', () => {
  for (const status of ['done', 'failed', 'expired']) {
    assert.equal(commandAction({ status, createdAt: ago(EXPIRE_AFTER_MS * 2) }, now), 'wait');
  }
});
