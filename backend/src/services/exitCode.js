// One-time admin access code per screen. A person at the TV needs it to leave the player or open its
// hidden admin screen. The TV checks it offline against a salted hash from the manifest; after a code is
// used the TV tells the server, which issues the next one (and the TV picks up the new hash on its next sync).
import { randomInt } from 'node:crypto';
import { sha256Hex } from '../lib/crypto.js';

export const generateExitCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** Salt sent to the TV; the TV computes sha256(salt + code). Per-screen so equal codes differ. */
export const exitCodeSalt = (deviceId) => `signage-exit-code:${deviceId}:`;
export const hashExitCode = (deviceId, code) => sha256Hex(exitCodeSalt(deviceId) + code);
