export const COMMAND_TYPES = [
  'refresh_playlist',
  'restart_app',
  'reboot',
  'clear_cache',
  'screenshot',
  'update_app',
  'set_server_url',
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
