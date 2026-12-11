import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Centered pop-up over a dimmed page. Closes with the × button or the Escape key
 * (not by clicking outside, so a half-filled form is not lost by a stray click).
 */
export function Modal({
  title,
  onClose,
  children,
  closeDisabled = false,
  size = 'md',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** True while saving, so the pop-up is not closed mid-save. */
  closeDisabled?: boolean;
  /** sm = confirmations (480px); md = forms (880px); lg = documents (1100px, nearly full height). */
  size?: 'sm' | 'md' | 'lg';
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || closeDisabled) return;
      // Only the top pop-up closes when two are open (profile, then its resume).
      const all = document.querySelectorAll('.modal-backdrop');
      if (all[all.length - 1] === backdrop.current) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, closeDisabled]);

  useEffect(() => {
    // Stop the page behind from scrolling, and put the cursor in the first field.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLElement>('input:not([disabled]), select, textarea')?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div className="modal-backdrop" ref={backdrop}>
      <div className={`modal${size === 'md' ? '' : ` modal-${size}`}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialog}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="modal-close" aria-label="Close" disabled={closeDisabled} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
