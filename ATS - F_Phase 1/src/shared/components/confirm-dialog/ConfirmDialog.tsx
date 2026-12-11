import type { ReactNode } from 'react';
import { Modal } from '../modal/Modal';

/** "Are you sure?" pop-up for actions that change status, ownership or remove something. */
export function ConfirmDialog({
  title,
  children,
  confirmText,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmText: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} onClose={onCancel} closeDisabled={busy} size="sm">
      <div className="confirm-text">{children}</div>
      <div className="modal-actions">
        <button type="button" className="btn o" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={`btn${danger ? ' danger' : ''}`} disabled={busy} onClick={onConfirm}>
          {busy ? 'Saving…' : confirmText}
        </button>
      </div>
    </Modal>
  );
}
