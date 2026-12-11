import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icon/Icon';
import { PlannedChip, PLANNED_TIP } from '../planned/Planned';

export interface MenuAction {
  label: string;
  icon?: IconName;
  onSelect?: () => void;
  danger?: boolean;
  /** Disabled with a reason shown as a tooltip. */
  disabledReason?: string;
  planned?: boolean;
  /** Draws a line above this item. */
  separator?: boolean;
}

/** "⋮" button that opens a small list of row actions. Closes on outside click or Escape. */
export function ActionMenu({ actions, label = 'More actions', trigger }: { actions: MenuAction[]; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={box}>
      <button type="button" className="ib" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {trigger ?? <Icon name="more" />}
      </button>
      {open && (
        <div className="menu" role="menu">
          {actions.map((a) => {
            const off = a.planned || !!a.disabledReason;
            return (
              <div key={a.label}>
                {a.separator && <div className="msep" />}
                <button
                  type="button"
                  role="menuitem"
                  className={`mi${off ? ' dis' : ''}${a.danger ? ' danger' : ''}`}
                  disabled={off}
                  title={a.planned ? PLANNED_TIP : a.disabledReason}
                  onClick={() => {
                    setOpen(false);
                    a.onSelect?.();
                  }}
                >
                  {a.icon && <Icon name={a.icon} />}
                  {a.label}
                  {a.planned && <PlannedChip />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
