import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { normalizeServerUrl, COMMAND_TYPES } from '../src/services/commands.js';
import { hashExitPin, EXIT_PIN_PREFIX } from '../src/data/appSettings.js';

test('set_server_url accepts only clean http(s) addresses', () => {
  assert.ok(COMMAND_TYPES.includes('set_server_url'));
  assert.equal(normalizeServerUrl('https://signage.elbharat.com/'), 'https://signage.elbharat.com');
  assert.equal(normalizeServerUrl('  http://192.168.1.21:4150 '), 'http://192.168.1.21:4150');
  assert.equal(normalizeServerUrl('https://example.com/signage//'), 'https://example.com/signage');
  for (const bad of ['', null, 'signage.elbharat.com', 'ftp://x.com', 'javascript:alert(1)', 'https://a.com/?x=1', 'https://u:p@a.com']) {
    assert.equal(normalizeServerUrl(bad), null, String(bad));
  }
});

test('exit PIN hash matches what the TV computes: sha256(prefix + pin) as lowercase hex', () => {
  const expected = createHash('sha256').update(`signage-exit-pin:4321`, 'utf8').digest('hex');
  assert.equal(EXIT_PIN_PREFIX, 'signage-exit-pin:');
  assert.equal(hashExitPin('4321'), expected);
  assert.notEqual(hashExitPin('4321'), hashExitPin('1234'));
});
