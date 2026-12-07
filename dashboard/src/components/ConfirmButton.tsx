import { useState, type ReactNode } from 'react';
import { Button, type ButtonSize, type ButtonVariant } from './Button';
import { Modal } from './Modal';
import { errorMessage } from '../api';

interface Props {
  onConfirm: () => Promise<unknown> | unknown;
  children: ReactNode;
  title?: string;
  message?: ReactNode;
  confirmLabel?: string;
  className?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Render as plain text link instead of pill button (e.g. inline table actions). */
  asLink?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

/** Button that asks for confirmation in a modal before running an action. */
export function ConfirmButton({
  onConfirm,
  children,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Confirm',
  className = '',
  variant = 'secondary',
  size = 'md',
  asLink = false,
  danger,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      setOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {asLink ? (
        <button type="button" className={className || 'link'} disabled={disabled} onClick={() => setOpen(true)}>
          {children}
        </button>
      ) : (
        <Button variant={variant} size={size} className={className} disabled={disabled} onClick={() => setOpen(true)}>
          {children}
        </Button>
      )}
      {open && (
        <Modal
          title={title}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={busy}>
                {confirmLabel}
              </Button>
            </>
          }
        >
          {message && <p>{message}</p>}
          {error && <div className="alert alert-error">{error}</div>}
        </Modal>
      )}
    </>
  );
}
