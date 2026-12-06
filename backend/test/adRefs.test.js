import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseCode, uniqueCode, formatRef, CODE_RE } from '../src/services/adRefs.js';

test('advertiser code comes from the first word of the name', () => {
  assert.equal(baseCode('Acme Corp'), 'ACME');
  assert.equal(baseCode('Reliance Retail'), 'RELIAN');
  assert.equal(baseCode('  big-bazaar '), 'BIGBAZ');
  assert.equal(baseCode('KFC'), 'KFC');
  assert.equal(baseCode('A1 Motors'), 'A1MOTO');
  assert.equal(baseCode('Café Coffee Day'), 'CAFE');
  assert.equal(baseCode('ॐ'), 'ADV');
  assert.equal(baseCode(''), 'ADV');
  for (const n of ['Acme Corp', 'KFC', '', 'ॐ', 'A1 Motors']) assert.match(baseCode(n), CODE_RE);
});

test('codes are made unique with a number suffix, staying within 10 chars', () => {
  assert.equal(uniqueCode('ACME', new Set()), 'ACME');
  assert.equal(uniqueCode('ACME', new Set(['ACME'])), 'ACME2');
  assert.equal(uniqueCode('ACME', new Set(['ACME', 'ACME2'])), 'ACME3');
  const taken = new Set(['ABCDEFGHIJ', ...Array.from({ length: 8 }, (_, i) => `ABCDEFGHI${i + 2}`)]);
  assert.equal(uniqueCode('ABCDEFGHIJ', taken), 'ABCDEFGH10');
});

test('reference format is ELB-CODE-NNN', () => {
  assert.equal(formatRef('ACME', 7), 'ELB-ACME-007');
  assert.equal(formatRef('KFC', 1234), 'ELB-KFC-1234');
});
