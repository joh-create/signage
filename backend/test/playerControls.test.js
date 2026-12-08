import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { normalizeServerUrl, COMMAND_TYPES } from '../src/services/commands.js';
import { hashExitCode, exitCodeSalt, generateExitCode } from '../src/services/exitCode.js';

test('set_server_url accepts only clean http(s) addresses', () => {
  assert.ok(COMMAND_TYPES.includes('set_server_url'));
  assert.equal(normalizeServerUrl('https://signage.elbharat.com/'), 'https://signage.elbharat.com');
  assert.equal(normalizeServerUrl('  http://192.168.1.21:4150 '), 'http://192.168.1.21:4150');
  assert.equal(normalizeServerUrl('https://example.com/signage//'), 'https://example.com/signage');
  for (const bad of ['', null, 'signage.elbharat.com', 'ftp://x.com', 'javascript:alert(1)', 'https://a.com/?x=1', 'https://u:p@a.com']) {
    assert.equal(normalizeServerUrl(bad), null, String(bad));
  }
});

test('exit code hash matches what the TV computes: sha256(salt + code) as lowercase hex', () => {
  const expected = createHash('sha256').update('signage-exit-code:7:123456', 'utf8').digest('hex');
  assert.equal(exitCodeSalt(7), 'signage-exit-code:7:');
  assert.equal(hashExitCode(7, '123456'), expected);
  assert.notEqual(hashExitCode(7, '123456'), hashExitCode(8, '123456'));
});

test('generated exit codes are 6 digits', () => {
  for (let i = 0; i < 200; i++) assert.match(generateExitCode(), /^\d{6}$/);
});
