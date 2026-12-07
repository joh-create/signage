import type { ReactNode } from 'react';
import type { CommandStatus, Device } from '../types';

export function DeviceStatusBadge({ device }: { device: Pick<Device, 'status' | 'online'> }) {
  if (device.status === 'pending') return <span className="badge badge-warn">Pending</span>;
  if (device.status === 'disabled') return <span className="badge badge-muted">Disabled</span>;
  return device.online ? (
    <span className="badge badge-ok"><span className="dot" /> Online</span>
  ) : (
    <span className="badge badge-bad"><span className="dot" /> Offline</span>
  );
}

const COMMAND_CLASS: Record<CommandStatus, string> = {
  pending: 'badge-muted',
  sent: 'badge-info',
  done: 'badge-ok',
  failed: 'badge-bad',
  expired: 'badge-muted',
};

export function CommandStatusBadge({ status }: { status: CommandStatus }) {
  return <span className={`badge ${COMMAND_CLASS[status]}`}>{status}</span>;
}

export function Badge({ children, tone = 'muted', dot = false }: { children: ReactNode; tone?: 'ok' | 'bad' | 'warn' | 'info' | 'muted'; dot?: boolean }) {
  return (
    <span className={`badge badge-${tone}`}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}
