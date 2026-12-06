import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canManageSubmission } from '../src/lib/scope.js';

const sub = (over = {}) => ({ id: 1, venue_id: 5, assigned_to: null, status: 'new', ...over });

test('admin and manager may manage any submission they can see', () => {
  for (const role of ['admin', 'manager']) {
    assert.equal(canManageSubmission({ id: 9, role }, sub(), [5]), true, role);
    assert.equal(canManageSubmission({ id: 9, role }, sub({ venue_id: 99 }), [5]), true, `${role} other venue`);
  }
});

test('agent may manage a submission in their venue or assigned to them, not others', () => {
  const agent = { id: 7, role: 'agent' };
  assert.equal(canManageSubmission(agent, sub({ venue_id: 5 }), [5]), true, 'in venue');
  assert.equal(canManageSubmission(agent, sub({ venue_id: 99, assigned_to: 7 }), [5]), true, 'assigned to me');
  assert.equal(canManageSubmission(agent, sub({ venue_id: 99, assigned_to: 8 }), [5]), false, 'not mine');
  assert.equal(canManageSubmission(agent, sub({ venue_id: null, assigned_to: null }), []), false, 'no scope');
});

test('viewer is read-only', () => {
  assert.equal(canManageSubmission({ id: 3, role: 'viewer' }, sub({ venue_id: 5 }), [5]), false);
});
