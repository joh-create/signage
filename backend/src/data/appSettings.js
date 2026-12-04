// Global player settings edited in the dashboard (Settings → Player), stored as name/value rows.
import { config } from '../config.js';
import { query, one, tx } from '../db.js';
import { sha256Hex } from '../lib/crypto.js';

/** The exit PIN is never stored or sent in clear: screens compare sha256(prefix + pin). */
export const EXIT_PIN_PREFIX = 'signage-exit-pin:';
export const hashExitPin = (pin) => sha256Hex(EXIT_PIN_PREFIX + pin);

const KEYS = {
  exitPinHash: 'exit_pin_hash',
  autoUpdate: 'auto_update',
  heartbeatSec: 'heartbeat_sec',
  commandPollSec: 'command_poll_sec',
  manifestPollSec: 'manifest_poll_sec',
};

const intOr = (v, d) => (v == null || v === '' ? d : Number.parseInt(v, 10));

/** Effective settings: stored values with config defaults. */
export async function getAppSettings() {
  const rows = await query('SELECT name, value FROM app_settings');
  const m = new Map(rows.map((r) => [r.name, r.value]));
  return {
    exitPinHash: m.get(KEYS.exitPinHash) || null,
    autoUpdate: m.get(KEYS.autoUpdate) === '1',
    heartbeatSec: intOr(m.get(KEYS.heartbeatSec), config.deviceSettings.heartbeatSec),
    commandPollSec: intOr(m.get(KEYS.commandPollSec), config.deviceSettings.commandPollSec),
    manifestPollSec: intOr(m.get(KEYS.manifestPollSec), config.deviceSettings.manifestPollSec),
  };
}

/**
 * Saves the given fields (undefined = unchanged). exitPin: digits sets it, null clears it.
 * Stored as strings; booleans as '1'/'0'.
 */
export async function saveAppSettings({ exitPin, autoUpdate, heartbeatSec, commandPollSec, manifestPollSec }) {
  const values = {
    [KEYS.exitPinHash]: exitPin === undefined ? undefined : exitPin === null ? null : hashExitPin(exitPin),
    [KEYS.autoUpdate]: autoUpdate === undefined ? undefined : autoUpdate ? '1' : '0',
    [KEYS.heartbeatSec]: heartbeatSec === undefined ? undefined : String(heartbeatSec),
    [KEYS.commandPollSec]: commandPollSec === undefined ? undefined : String(commandPollSec),
    [KEYS.manifestPollSec]: manifestPollSec === undefined ? undefined : String(manifestPollSec),
  };
  const entries = Object.entries(values).filter(([, v]) => v !== undefined);
  if (!entries.length) return;
  await tx(async (q) => {
    for (const [name, value] of entries) {
      await q('DELETE FROM app_settings WHERE name = ?', [name]);
      if (value !== null) await q('INSERT INTO app_settings (name, value) VALUES (?, ?)', [name, value]);
    }
  });
}

/** Newest ready release, or null. */
export const latestRelease = () =>
  one(`SELECT id, version_code, version_name FROM app_releases WHERE status = 'ready' ORDER BY version_code DESC LIMIT 1`);
