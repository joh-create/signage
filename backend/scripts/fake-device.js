// Simulates an Android player against the API, for testing without hardware.
//   npm run fake-device            (uses PORT from .env)
//   API_URL=http://host:port/api/v1 node scripts/fake-device.js
// Env: API_URL, FAKE_DEVICE_FILE (state file, default .fake-device.json), SPEED (playback speed-up, default 10)
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { currentLoop } from '../public/player/rotation.js';

const API = (process.env.API_URL || `http://localhost:${process.env.PORT || 4000}/api/v1`).replace(/\/+$/, '');
const STATE_FILE = process.env.FAKE_DEVICE_FILE || '.fake-device.json';
const SPEED = Number(process.env.SPEED || 10);
const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

let state = {};
try {
  state = JSON.parse(await readFile(STATE_FILE, 'utf8'));
} catch {
  state = { hardwareId: `fake-${randomUUID()}` };
}
const save = () => writeFile(STATE_FILE, JSON.stringify(state, null, 2));

async function api(method, path, body, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  let payload = body;
  if (body && !Buffer.isBuffer(body)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(API + path, { method, headers, body: payload });
  if (res.status === 401 && state.token) {
    log('token rejected, re-registering');
    delete state.token;
    await save();
    throw new Error('unauthorized');
  }
  if (res.status === 304) return { status: 304 };
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  return { status: res.status, data, etag: res.headers.get('etag') };
}

async function register() {
  for (;;) {
    let data;
    try {
      ({ data } = await api('POST', '/device/register', {
        hardwareId: state.hardwareId,
        model: 'FakeDevice',
        osVersion: 'node',
        appVersion: '0.0.0-fake',
      }));
    } catch (err) {
      log(`register failed (${err.message}); retrying in 10 s`);
      await sleep(10_000);
      continue;
    }
    log(`PAIRING CODE: ${data.pairingCode}  (enter it in the dashboard, expires ${data.expiresAt})`);
    for (;;) {
      await sleep(5000);
      try {
        const poll = await api('POST', '/device/register/poll', { registrationSecret: data.registrationSecret });
        if (poll.data.status === 'claimed') {
          state.token = poll.data.deviceToken;
          state.deviceId = poll.data.deviceId;
          await save();
          log(`claimed as device #${state.deviceId}`);
          return;
        }
      } catch (err) {
        if (!/-> 404/.test(err.message)) {
          log(`poll failed (${err.message}); retrying`);
          continue; // API briefly down: keep the same code
        }
        log('pairing code expired; re-registering');
        break;
      }
    }
  }
}

let manifest = null;
let etag = null;
let currentAdId = null;
const playLogs = [];
const startedAt = Date.now();

async function syncManifest() {
  const res = await api('GET', '/device/manifest', null, etag ? { 'If-None-Match': etag } : {});
  if (res.status === 304) return;
  manifest = res.data;
  etag = res.etag;
  const loop = currentLoop(manifest.ads, { timeZone: manifest.timezone });
  log(`manifest ${manifest.version.slice(0, 8)}: ${manifest.ads.length} ads assigned; loop now: ${loop.map((a) => `${a.title}(p${a.priority})`).join(' → ') || '(nothing active)'}`);
}

async function handleCommands(commands) {
  for (const c of commands) {
    log(`command #${c.id} ${c.type}`, c.payload ?? '');
    let result = { simulated: true };
    if (c.type === 'refresh_playlist') {
      etag = null;
      await syncManifest();
    } else if (c.type === 'screenshot') {
      await api('POST', '/device/screenshot', TINY_JPEG, { 'Content-Type': 'image/jpeg' });
    } else if (c.type === 'update_app') {
      const { data } = await api('GET', `/device/app-update${c.payload?.releaseId ? `?releaseId=${c.payload.releaseId}` : ''}`);
      result = { versionCode: data.versionCode };
    }
    await api('POST', `/device/commands/${c.id}/result`, { status: 'done', result });
  }
}

async function heartbeat() {
  const { data } = await api('POST', '/device/heartbeat', {
    appVersion: '0.0.0-fake',
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    freeStorageMb: 12000,
    totalStorageMb: 16000,
    currentAdId,
    wifiSsid: 'FakeWifi',
    wifiRssi: -55,
    lastError: null,
    manifestVersion: manifest?.version ?? null,
  });
  if (data.manifestVersion !== manifest?.version) await syncManifest();
  await handleCommands(data.commands);
}

async function pollCommands() {
  const { data } = await api('GET', '/device/commands');
  if (data.manifestVersion !== manifest?.version) await syncManifest();
  await handleCommands(data.commands);
}

async function flushLogs() {
  while (playLogs.length) {
    const batch = playLogs.slice(0, 500);
    const { data } = await api('POST', '/device/play-logs', { logs: batch });
    playLogs.splice(0, batch.length);
    log(`uploaded ${data.accepted} play logs`);
  }
}

async function playLoop() {
  for (;;) {
    const loop = manifest ? currentLoop(manifest.ads, { timeZone: manifest.timezone }) : [];
    if (!loop.length) {
      currentAdId = null;
      await sleep(5000);
      continue;
    }
    for (const ad of loop) {
      const duration = ad.durationMs || 10000;
      currentAdId = ad.adId;
      const start = new Date();
      await sleep(duration / SPEED);
      playLogs.push({ id: randomUUID(), adId: ad.adId, startedAt: start.toISOString(), durationMs: duration, completed: true });
    }
  }
}

function every(sec, fn) {
  const run = async () => {
    try {
      if (state.token) await fn();
    } catch (err) {
      log(`${fn.name} failed: ${err.message}`);
    }
  };
  setInterval(run, sec * 1000);
  return run();
}

log(`API ${API}, hardwareId ${state.hardwareId}`);
if (!state.token) await register();
await syncManifest().catch((e) => log(e.message));
const s = manifest?.settings ?? { heartbeatSec: 120, commandPollSec: 30 };
every(s.heartbeatSec, heartbeat);
every(s.commandPollSec, pollCommands);
every(30, flushLogs);
let registering = false;
setInterval(async () => {
  if (state.token || registering) return;
  registering = true;
  await register().catch((e) => log(e.message));
  registering = false;
}, 10_000);
playLoop();
