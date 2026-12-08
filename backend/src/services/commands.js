export const COMMAND_TYPES = [
  'refresh_playlist',
  'restart_app',
  'reboot',
  'clear_cache',
  'screenshot',
  'update_app',
  'set_server_url',
  'set_wifi',
  'scan_wifi',
  'screen_on',
  'screen_off',
];

/** Validates and normalizes a set_server_url target: absolute http(s) URL, no trailing slash. */
export function normalizeServerUrl(value) {
  let u;
  try {
    u = new URL(String(value ?? '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.search || u.hash || u.username || u.password) return null;
  return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
}
export const REDELIVER_AFTER_MS = 10 * 60 * 1000;
export const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Decide what to do with a command right now.
 * @returns {'deliver'|'expire'|'wait'}
 */
export function commandAction(cmd, now = new Date()) {
  const t = now.getTime();
  if (cmd.status !== 'pending' && cmd.status !== 'sent') return 'wait';
  if (t - new Date(cmd.createdAt).getTime() > EXPIRE_AFTER_MS) return 'expire';
  if (cmd.status === 'pending') return 'deliver';
  if (!cmd.sentAt || t - new Date(cmd.sentAt).getTime() > REDELIVER_AFTER_MS) return 'deliver';
  return 'wait';
}

/**
 * Validates a set_wifi payload: network name (1-32 chars), optional password (WPA: 8-63 chars; empty =
 * open network), optional hidden flag. Returns {value} or {error}.
 */
export function normalizeWifi(payload) {
  const ssid = String(payload?.ssid ?? '').trim();
  const password = String(payload?.password ?? '');
  if (!ssid || Buffer.byteLength(ssid) > 32) return { error: 'Wi-Fi name must be 1-32 characters' };
  if (password && (password.length < 8 || password.length > 63)) return { error: 'Wi-Fi password must be 8-63 characters (leave empty for an open network)' };
  return { value: { ssid, password, hidden: !!payload?.hidden } };
}
