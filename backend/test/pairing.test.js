import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePairingCode,
  normalizePairingCode,
  isValidPairingCode,
  PAIRING_ALPHABET,
} from '../src/services/pairing.js';

test('generates 6-char codes from the unambiguous alphabet', () => {
  for (let i = 0; i < 500; i++) {
    const code = generatePairingCode();
    assert.equal(code.length, 6);
    assert.ok([...code].every((c) => PAIRING_ALPHABET.includes(c)), code);
    assert.ok(isValidPairingCode(code));
  }
});

test('uses the injected random source', () => {
  assert.equal(generatePairingCode(() => 0), 'AAAAAA');
  assert.equal(generatePairingCode(() => PAIRING_ALPHABET.length - 1), '999999');
});

test('normalizes user input', () => {
  assert.equal(normalizePairingCode(' ab3-k9z '), 'AB3K9Z');
  assert.equal(normalizePairingCode(null), '');
});

test('rejects ambiguous or malformed codes', () => {
  assert.equal(isValidPairingCode('ABCDE'), false);
  assert.equal(isValidPairingCode('ABCDE0'), false); // 0 not in alphabet
  assert.equal(isValidPairingCode('ABCDEI'), false); // I not in alphabet
  assert.equal(isValidPairingCode('abcdef'), false);
});
