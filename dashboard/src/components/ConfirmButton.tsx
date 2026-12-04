import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import { errorMessage } from '../api';

interface Props {
  onConfirm: () => Promise<unknown> | unknown;
  children: ReactNode;
  title?: string;
  message?: ReactNode;
  confirmLabel?: string;
  className?: string;
  danger?: boolean;
  disabled?: boolean;
}

/** Button that asks for confirmation in a modal before running an action. */
export function ConfirmButton({
  onConfirm, children, title = 'Are you sure?', message, confirmLabel = 'Confirm', className = 'btn', danger, disabled,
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
      <button type="button" className={className} disabled={disabled} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && (
        <Modal
          title={title}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <button className="btn" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
              <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={confirm} disabled={busy}>
                {busy ? 'Working…' : confirmLabel}
              </button>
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
