import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = './tmp-test-storage';
const { signLocal, verifyLocal, localPath, localRoot, presignGet } = await import('../src/storage.js');

test('signed URLs verify for the same method/key and before expiry', () => {
  const exp = 2_000_000_000;
  const sig = signLocal('GET', 'ads/1/a.mp4', exp);
  assert.ok(verifyLocal('GET', 'ads/1/a.mp4', String(exp), sig, 1_000));
  assert.equal(verifyLocal('PUT', 'ads/1/a.mp4', String(exp), sig, 1_000), false);
  assert.equal(verifyLocal('GET', 'ads/2/a.mp4', String(exp), sig, 1_000), false);
  assert.equal(verifyLocal('GET', 'ads/1/a.mp4', String(exp), sig, exp + 1), false);
  assert.equal(verifyLocal('GET', 'ads/1/a.mp4', 'abc', sig, 1_000), false);
  assert.equal(verifyLocal('GET', 'ads/1/a.mp4', String(exp), undefined, 1_000), false);
});

test('localPath rejects traversal outside the storage root', () => {
  assert.equal(localPath('ads/1/a.mp4'), path.join(localRoot, 'ads', '1', 'a.mp4'));
  assert.equal(localPath('../secret'), null);
  assert.equal(localPath('ads/../../x'), null);
});

test('presigned GET points at the backend /files route', async () => {
  const url = new URL(await presignGet('ads/1/my file.mp4', 60));
  assert.equal(url.pathname, '/files/ads/1/my%20file.mp4');
  assert.ok(url.searchParams.get('sig'));
});
