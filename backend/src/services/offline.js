/** Active, currently-online devices whose last contact is older than the threshold. */
export function findNewlyOffline(devices, now, offlineAfterSec) {
  const cutoff = now.getTime() - offlineAfterSec * 1000;
  return devices.filter(
    (d) => d.status === 'active' && d.online && d.lastSeenAt && new Date(d.lastSeenAt).getTime() < cutoff,
  );
}

/** A device coming back should alert only if it had been seen before and is marked offline. */
export const isBackOnline = (d) => d.status === 'active' && !d.online && d.lastSeenAt != null;

const where = (d) => (d.venueName ? ` at ${d.venueName}` : '');

export const offlineMessage = (d) =>
  `🔴 Screen "${d.name}"${where(d)} is OFFLINE (last seen ${new Date(d.lastSeenAt).toISOString()}).`;

export const onlineMessage = (d) => `🟢 Screen "${d.name}"${where(d)} is back ONLINE.`;
