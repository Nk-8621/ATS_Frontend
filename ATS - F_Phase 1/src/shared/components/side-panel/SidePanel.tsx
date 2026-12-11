import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icon/Icon';

/**
 * Form panel that slides in from the right (new requisition, add candidate, schedule interview…).
 * Closes with × , Cancel or Escape; not by clicking outside, so a half-filled form is not lost.
 */
export function SidePanel({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
  busy = false,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Main buttons; a Cancel button is added on the right. */
  footer?: ReactNode;
  wide?: boolean;
  /** True while saving: the panel cannot be closed. */
  busy?: boolean;
}) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !document.querySelector('.modal-backdrop')) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input:not([disabled]):not([type=file]), select, textarea')?.focus();
  }, []);

  return createPortal(
    <>
      <div className="overlay" />
      <aside className={`panel${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel}>
        <div className="pn-h">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <div className="mu">{subtitle}</div>}
          </div>
          <span className="sp" />
          <button type="button" className="ib" aria-label="Close" disabled={busy} onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="pn-b">{children}</div>
        <div className="pn-f">
          {footer}
          <button type="button" className="btn o" style={{ marginLeft: 'auto' }} disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </aside>
    </>,
    document.body,
  );
}
