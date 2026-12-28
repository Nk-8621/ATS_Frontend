
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icon/Icon';

interface SidePanelProps {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
}

/**
 * Form panel that slides in from the right.
 * Closes with the close icon, custom footer buttons or Escape.
 */
export function SidePanel({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
  busy = false,
}: SidePanelProps) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);

  // Close panel using Escape key.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !busy &&
        !document.querySelector('.modal-backdrop')
      ) {
        onClose();
      }
    };

    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, busy]);

  // Automatically focus the first available input.
  useEffect(() => {
    panel.current
      ?.querySelector<HTMLElement>(
        'input:not([disabled]):not([type=file]), select, textarea',
      )
      ?.focus();
  }, []);

  return createPortal(
    <>
      <div className="overlay" />

      <aside
        className={`panel${wide ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panel}
      >
        {/* Header */}
        <div className="pn-h">
          <div>
            <h2 id={titleId}>{title}</h2>

            {subtitle && (
              <div className="mu">{subtitle}</div>
            )}
          </div>

          <span className="sp" />

          <button
            type="button"
            className="ib"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="pn-b">
          {children}
        </div>

        {/* Custom Footer */}
        {footer && (
          <div className="pn-f">
            {footer}
          </div>
        )}
      </aside>
    </>,
    document.body,
  );
}
