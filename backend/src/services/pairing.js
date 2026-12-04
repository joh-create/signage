import { randomInt } from 'node:crypto';

// No 0/O/1/I to avoid misreading codes on a screen across a room.
export const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 6;
export const PAIRING_TTL_MS = 15 * 60 * 1000;

export function generatePairingCode(rand = randomInt) {
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) code += PAIRING_ALPHABET[rand(PAIRING_ALPHABET.length)];
  return code;
}

/** Accepts user input like "ab3 k9z" or "AB3-K9Z". */
export function normalizePairingCode(input) {
  return String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const CODE_RE = new RegExp(`^[${PAIRING_ALPHABET}]{${PAIRING_CODE_LENGTH}}$`);
export const isValidPairingCode = (code) => CODE_RE.test(code);
