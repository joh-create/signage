// Web player: same device API and behaviour as the Android app, minus kiosk lockdown.
// Open http://<server>:<port>/player on any tablet or browser. No build step, no dependencies.
// Media is cached in IndexedDB (works on plain-http LAN pages), so playback survives API outages and reloads.
import { currentLoop } from './rotation.js';

const API = '/api/v1';
const APP_VERSION = 'web-1.0';
const LS = {
  hw: 'sg.hardwareId',
  token: 'sg.deviceToken',
  deviceId: 'sg.deviceId',
  manifest: 'sg.manifest',
  logs: 'sg.playLogs',
  done: 'sg.executedCommands',
};
const MAX_QUEUED_LOGS = 5000;
const startedAt = Date.now();

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lsGet = (k, d = null) => {
  try {
    const v = localStorage.getItem(k);
    return v == null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const lsSet = (k, v) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* quota: ignore */
  }
};

let lastError = null;
const noteError = (where, err) => {
  lastError = `${where}: ${err?.message || err}`.slice(0, 500);
  console.warn('[player]', lastError);
};
window.addEventListener('error', (e) => noteError('error', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => noteError('promise', e.reason));

// crypto.randomUUID needs a secure context (https); getRandomValues works everywhere.
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------------------------------------------------------------- HTTP

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

async function api(method, path, { body, auth = true, headers = {}, timeoutMs = 15000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const token = lsGet(LS.token);
    const res = await fetch(API + path, {
      method,
      signal: ctrl.signal,
      cache: 'no-store',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 304) return { status: 304, data: null, headers: res.headers };
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      if (auth && res.status === 401) onUnauthorized();
      throw new HttpError(res.status, data);
    }
    return { status: res.status, data, headers: res.headers };
  } finally {
    clearTimeout(timer);
  }
}

let unauthorizedHandled = false;
function onUnauthorized() {
  // Token revoked or device deleted: forget it and pair again.
  if (unauthorizedHandled) return;
  unauthorizedHandled = true;
  lsSet(LS.token, null);
  lsSet(LS.deviceId, null);
  setTimeout(() => location.reload(), 500);
}

// ---------------------------------------------------------------- media cache (IndexedDB)

const idb = (() => {
  let dbp = null;
  const open = () =>
    (dbp ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('signage-player', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('media');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('media', mode);
      const out = fn(tx.objectStore('media'));
      tx.oncomplete = () => resolve(out?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    put: (k, v) => run('readwrite', (s) => s.put(v, k)),
    del: (k) => run('readwrite', (s) => s.delete(k)),
    keys: () => run('readonly', (s) => s.getAllKeys()),
    clear: () => run('readwrite', (s) => s.clear()),
  };
})();

const objectUrls = new Map(); // sha256 -> blob: URL

async function sha256Hex(blob) {
  if (!crypto.subtle) return null; // not available on plain-http LAN pages
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function ensureMedia(ad) {
  if (objectUrls.has(ad.sha256)) return true;
  let blob = await idb.get(ad.sha256).catch(() => null);
  if (!blob) {
    if (!ad.url) return false;
    const res = await fetch(ad.url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`download ${ad.adId}: HTTP ${res.status}`);
    blob = await res.blob();
    if (ad.sizeBytes && blob.size !== ad.sizeBytes) throw new Error(`download ${ad.adId}: size mismatch`);
    const hash = await sha256Hex(blob);
    if (hash && hash !== ad.sha256) throw new Error(`download ${ad.adId}: checksum mismatch`);
    blob = new Blob([blob], { type: ad.mimeType });
    await idb.put(ad.sha256, blob).catch((e) => noteError('cache', e)); // still playable from memory
  }
  objectUrls.set(ad.sha256, URL.createObjectURL(blob));
  return true;
}

async function evictUnused(manifest) {
  const keep = new Set(manifest.ads.map((a) => a.sha256));
  for (const [sha, url] of objectUrls) {
    if (!keep.has(sha)) {
      URL.revokeObjectURL(url);
      objectUrls.delete(sha);
    }
  }
  const keys = await idb.keys().catch(() => []);
  for (const k of keys) if (!keep.has(k)) await idb.del(k).catch(() => {});
}

// ---------------------------------------------------------------- manifest sync

let manifest = lsGet(LS.manifest);
let lastSyncAt = null;
let syncing = null;

function sync() {
  syncing ??= (async () => {
    try {
      const etag = manifest?.version ? `"${manifest.version}"` : undefined;
      const res = await api('GET', '/device/manifest', { headers: etag ? { 'If-None-Match': etag } : {} });
      if (res.status === 200 && res.data?.ads) {
        manifest = res.data;
        lsSet(LS.manifest, manifest);
        if (!soundAllowed()) layerVideos.forEach((v) => (v.muted = true)); // mute immediately
      }
      lastSyncAt = new Date();
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 403)) noteError('sync', e);
    }
    if (manifest) {
      for (const ad of manifest.ads) {
        try {
          await ensureMedia(ad);
        } catch (e) {
          noteError('media', e);
        }
      }
      await evictUnused(manifest).catch(() => {});
    }
  })().finally(() => (syncing = null));
  return syncing;
}

const playable = (ad) => objectUrls.has(ad.sha256);

// ---------------------------------------------------------------- playback

const layers = [$('layerA'), $('layerB')];
let front = 0;
let currentAdId = null;
let loop = [];
let loopKey = '';
let loopIndex = 0;
let wakeHint = null;

function activeLoop() {
  if (!manifest) return [];
  return currentLoop(manifest.ads, { timeZone: manifest.timezone, isPlayable: playable });
}

// ---------------------------------------------------------------- sound
// Browsers only allow sound after a user tap. One persistent <video> per layer is "unlocked" during the tap
// (needed on iPhone/iPad, where unlocking is per element), then reused for every video ad.
let soundOn = false;
// Per-screen setting from the dashboard (manifest.settings.sound); default on.
const soundAllowed = () => manifest?.settings?.sound !== false;
const layerVideos = layers.map(() => {
  const v = document.createElement('video');
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'auto';
  return v;
});

function unlockSound() {
  if (soundOn) return;
  soundOn = true;
  for (const v of layerVideos) {
    if (v.src) continue; // already in use for an ad
    v.muted = false;
    v.src = './nosleep.mp4';
    v.play().then(() => { if (v.src.endsWith('nosleep.mp4')) v.pause(); }).catch(() => {});
  }
}
// Any tap on the screen (e.g. after an automatic restart) turns sound on.
document.addEventListener('pointerdown', unlockSound, { passive: true });

function mountMedia(ad) {
  const idx = 1 - front;
  const layer = layers[idx];
  layer.replaceChildren();
  const src = objectUrls.get(ad.sha256);
  return new Promise((resolve) => {
    let el;
    const ready = (ok) => resolve(ok ? el : null);
    const t = setTimeout(() => ready(false), 8000);
    if (ad.type === 'video') {
      el = layerVideos[idx];
      el.onended = null;
      el.muted = !(soundOn && soundAllowed());
      el.oncanplay = () => (clearTimeout(t), ready(true));
      el.onerror = () => (clearTimeout(t), ready(false));
    } else {
      el = document.createElement('img');
      el.decoding = 'async';
      el.onload = () => (clearTimeout(t), ready(true));
      el.onerror = () => (clearTimeout(t), ready(false));
    }
    el.src = src;
    layer.appendChild(el);
  });
}

function show() {
  const next = 1 - front;
  layers[next].classList.add('on');
  layers[front].classList.remove('on');
  const old = layers[front];
  front = next;
  setTimeout(() => {
    if (!old.classList.contains('on')) {
      old.querySelectorAll('video').forEach((v) => v.pause());
      old.replaceChildren();
    }
  }, 700);
}

function hideAll() {
  layers.forEach((l) => {
    l.classList.remove('on');
    l.replaceChildren();
  });
  currentAdId = null;
}

async function playItem(ad) {
  const el = await mountMedia(ad);
  if (!el) return false; // broken file: skip silently
  const started = new Date();
  show();
  currentAdId = ad.adId;
  let completed = true;
  if (ad.type === 'video') {
    try {
      await el.play();
    } catch {
      // Sound not allowed yet (no tap since load): play muted instead of skipping the ad.
      el.muted = true;
      try {
        await el.play();
      } catch {
        completed = false;
      }
    }
    if (completed) {
      const limit = (ad.durationMs > 0 ? ad.durationMs : 60000) + 5000;
      completed = await new Promise((resolve) => {
        const t = setTimeout(() => resolve(false), limit);
        el.onended = () => (clearTimeout(t), resolve(true));
        el.onerror = () => (clearTimeout(t), resolve(false));
      });
    }
  } else {
    await sleep(ad.durationMs > 0 ? ad.durationMs : 10000);
  }
  queueLog({ id: uuid(), adId: ad.adId, startedAt: started.toISOString(), durationMs: Date.now() - started.getTime(), completed });
  return true;
}

async function playbackLoop() {
  for (;;) {
    try {
      const fresh = activeLoop();
      const key = `${manifest?.version}|${fresh.map((a) => a.adId).join(',')}`;
      if (key !== loopKey || loopIndex >= loop.length) {
        if (key !== loopKey) loopIndex = 0;
        loop = fresh;
        loopKey = key;
        loopIndex = 0;
      }
      if (!loop.length) {
        hideAll();
        await sleep(5000);
        continue;
      }
      const ad = loop[loopIndex++];
      const ok = await playItem(ad);
      if (!ok) await sleep(300);
    } catch (e) {
      noteError('playback', e);
      await sleep(2000);
    }
  }
}

// ---------------------------------------------------------------- play logs

function queueLog(entry) {
  const q = lsGet(LS.logs, []);
  q.push(entry);
  lsSet(LS.logs, q.slice(-MAX_QUEUED_LOGS));
}

async function uploadLogs() {
  const q = lsGet(LS.logs, []);
  if (!q.length) return;
  const batch = q.slice(0, 500);
  await api('POST', '/device/play-logs', { body: { logs: batch } });
  const sent = new Set(batch.map((l) => l.id));
  lsSet(LS.logs, lsGet(LS.logs, []).filter((l) => !sent.has(l.id)));
}

// ---------------------------------------------------------------- heartbeat & commands

async function storageMb() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return { free: Math.round((quota - usage) / 1048576), total: Math.round(quota / 1048576) };
  } catch {
    return { free: null, total: null };
  }
}

async function heartbeat() {
  const s = await storageMb();
  const { data } = await api('POST', '/device/heartbeat', {
    body: {
      appVersion: APP_VERSION,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      freeStorageMb: s.free,
      totalStorageMb: s.total,
      currentAdId,
      wifiSsid: null,
      wifiRssi: null,
      lastError,
      manifestVersion: manifest?.version ?? null,
    },
  });
  await handleServerState(data);
}

async function pollCommands() {
  const { data } = await api('GET', '/device/commands');
  await handleServerState(data);
}

async function handleServerState(data) {
  if (!data) return;
  if (data.manifestVersion && data.manifestVersion !== manifest?.version) sync();
  for (const cmd of data.commands || []) await runCommand(cmd);
}

async function report(cmd, status, result) {
  await api('POST', `/device/commands/${cmd.id}/result`, { body: { status, result } }).catch((e) => noteError('command', e));
}

async function runCommand(cmd) {
  const done = lsGet(LS.done, []);
  if (done.includes(cmd.id)) return report(cmd, 'done', { duplicate: true });
  lsSet(LS.done, [...done, cmd.id].slice(-200));
  try {
    switch (cmd.type) {
      case 'refresh_playlist':
        await sync();
        return report(cmd, 'done', { manifestVersion: manifest?.version ?? null });
      case 'clear_cache':
        objectUrls.forEach((u) => URL.revokeObjectURL(u));
        objectUrls.clear();
        await idb.clear();
        await sync();
        return report(cmd, 'done', null);
      case 'restart_app':
      case 'reboot':
        await report(cmd, 'done', { note: 'web player reloads the page' });
        return setTimeout(() => location.reload(), 500);
      case 'screenshot':
        return report(cmd, 'failed', { reason: 'not supported in web player' });
      case 'update_app':
        return report(cmd, 'done', { note: 'web player is updated by reloading; nothing to install' });
      default:
        return report(cmd, 'failed', { reason: `unknown command ${cmd.type}` });
    }
  } catch (e) {
    noteError('command', e);
    return report(cmd, 'failed', { reason: String(e?.message || e) });
  }
}

/** Run fn every `sec()` seconds forever; errors are noted, never thrown. */
function every(sec, fn) {
  (async () => {
    for (;;) {
      await sleep(sec() * 1000);
      try {
        await fn();
      } catch (e) {
        if (!(e instanceof HttpError && (e.status === 403 || e.status === 401))) noteError(fn.name, e);
      }
    }
  })();
}

// ---------------------------------------------------------------- registration

function hardwareId() {
  let id = lsGet(LS.hw);
  if (!id) {
    id = `web-${uuid()}`;
    lsSet(LS.hw, id);
  }
  return id;
}

function modelName() {
  const ua = navigator.userAgent;
  const m = ua.match(/\(([^)]+)\)/);
  return `Web ${m ? m[1] : 'browser'}`.slice(0, 128);
}

async function pair() {
  $('pair').classList.add('show');
  for (;;) {
    let reg;
    try {
      reg = (
        await api('POST', '/device/register', {
          auth: false,
          body: { hardwareId: hardwareId(), model: modelName(), osVersion: navigator.platform || null, appVersion: APP_VERSION },
        })
      ).data;
    } catch (e) {
      noteError('register', e);
      $('pairCode').textContent = '······';
      await sleep(10000);
      continue;
    }
    $('pairCode').textContent = reg.pairingCode;
    const expires = Date.parse(reg.expiresAt);
    while (Date.now() < expires) {
      await sleep(5000);
      try {
        const { data } = await api('POST', '/device/register/poll', { auth: false, body: { registrationSecret: reg.registrationSecret } });
        if (data?.status === 'claimed') {
          lsSet(LS.token, data.deviceToken);
          lsSet(LS.deviceId, data.deviceId);
          $('pair').classList.remove('show');
          return;
        }
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) break; // expired/unknown: register again
      }
    }
  }
}

// ---------------------------------------------------------------- start, wake lock, hidden info

// The Wake Lock API only exists on https pages. On plain-http LAN pages, a tiny muted looping video keeps
// the screen on (same trick as NoSleep.js): browsers don't sleep the display while a video plays.
let noSleepVideo = null;
function startNoSleepVideo() {
  if (!noSleepVideo) {
    noSleepVideo = document.createElement('video');
    noSleepVideo.src = './nosleep.mp4';
    noSleepVideo.muted = true;
    noSleepVideo.loop = true;
    noSleepVideo.playsInline = true;
    noSleepVideo.setAttribute('playsinline', '');
    noSleepVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.01;pointer-events:none;bottom:0;right:0';
    document.body.appendChild(noSleepVideo);
  }
  noSleepVideo.play().catch(() => {});
}

async function keepAwake() {
  try {
    if ('wakeLock' in navigator) {
      wakeHint = await navigator.wakeLock.request('screen');
      wakeHint.addEventListener?.('release', () => (wakeHint = null));
      return;
    }
  } catch {
    /* fall through to the video fallback */
  }
  startNoSleepVideo();
}

// When the page comes back (screen unlocked / tab re-opened), catch up immediately instead of waiting for timers.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!wakeHint) keepAwake();
  if (started && lsGet(LS.token)) {
    heartbeat().catch(() => {});
    pollCommands().catch(() => {});
    sync();
    uploadLogs().catch(() => {});
  }
});

async function goFullscreen() {
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } catch {
    /* iPhone Safari has no fullscreen API for pages; "Add to Home Screen" instead */
  }
}

function setupInfo() {
  let taps = [];
  $('corner').addEventListener('click', () => {
    const now = Date.now();
    taps = [...taps.filter((t) => now - t < 3000), now];
    if (taps.length >= 5) {
      taps = [];
      renderInfo();
      $('info').classList.add('show');
    }
  });
  $('btnClose').onclick = () => $('info').classList.remove('show');
  $('btnSync').onclick = async () => {
    await sync();
    renderInfo();
  };
  $('btnReset').onclick = async () => {
    if (!confirm('Unpair this screen? It will show a new pairing code.')) return;
    lsSet(LS.token, null);
    lsSet(LS.deviceId, null);
    lsSet(LS.manifest, null);
    await idb.clear().catch(() => {});
    location.reload();
  };
}

function renderInfo() {
  const lines = [
    `Device id:     ${lsGet(LS.deviceId) ?? '(not paired)'}`,
    `App:           ${APP_VERSION}`,
    `Hardware id:   ${hardwareId()}`,
    `Timezone:      ${manifest?.timezone ?? '-'}`,
    `Manifest:      ${manifest?.version?.slice(0, 12) ?? '-'}`,
    `Last sync:     ${lastSyncAt ? lastSyncAt.toLocaleString() : 'never'}`,
    `Ads assigned:  ${manifest?.ads.length ?? 0}  (cached: ${manifest ? manifest.ads.filter(playable).length : 0})`,
    `Current loop:  ${loop.map((a) => a.title ?? a.adId).join(' → ') || '(nothing active)'}`,
    `Queued logs:   ${lsGet(LS.logs, []).length}`,
    `Last error:    ${lastError ?? '-'}`,
  ];
  $('infoText').textContent = lines.join('\n');
}

let started = false;
async function start(fromTap) {
  if (started) return;
  started = true;
  if (fromTap) unlockSound(); // must run synchronously inside the tap
  $('start').classList.remove('show');
  goFullscreen();
  keepAwake();
  if (!lsGet(LS.token)) await pair();

  // Play cached content immediately, then sync in the background.
  if (manifest) for (const ad of manifest.ads) await ensureMedia(ad).catch(() => {});
  sync();
  playbackLoop();

  const s = () => manifest?.settings ?? { heartbeatSec: 120, commandPollSec: 30, manifestPollSec: 300 };
  heartbeat().catch(() => {});
  every(() => s().heartbeatSec, heartbeat);
  every(() => s().commandPollSec, pollCommands);
  every(() => s().manifestPollSec, sync);
  every(() => 30, uploadLogs);
}

setupInfo();
$('start').addEventListener('click', start);
// Already paired screens restart on their own (e.g. after a reload command); fullscreen needs a tap.
if (lsGet(LS.token)) start();
