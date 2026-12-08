import { query, one } from '../db.js';
import { generateExitCode, hashExitCode } from '../services/exitCode.js';

/** The screen's current code; creates the first one on demand. */
export async function ensureExitCode(deviceId) {
  const row = await one('SELECT exit_code FROM devices WHERE id = ?', [deviceId]);
  if (row?.exit_code) return row.exit_code;
  return rotateExitCode(deviceId);
}

/** Issue a new random code (different from the old one). */
export async function rotateExitCode(deviceId) {
  const old = (await one('SELECT exit_code FROM devices WHERE id = ?', [deviceId]))?.exit_code;
  let code = generateExitCode();
  while (code === old) code = generateExitCode();
  await query('UPDATE devices SET exit_code = ? WHERE id = ?', [code, deviceId]);
  return code;
}

/**
 * The TV reports that the code with this hash was used. Rotate only if it is still the current code,
 * so a repeated or stale report can't skip a fresh code the admin hasn't handed out yet.
 */
export async function consumeExitCode(deviceId, usedHash) {
  const row = await one('SELECT exit_code FROM devices WHERE id = ?', [deviceId]);
  if (row?.exit_code && hashExitCode(deviceId, row.exit_code) === String(usedHash).toLowerCase()) {
    await rotateExitCode(deviceId);
    return true;
  }
  return false;
}
