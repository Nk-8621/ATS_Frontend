import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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

/** "⋮" button that opens a small list of row actions. Closes on outside click, Escape, scroll or resize.
 *  The list is placed on screen (fixed position): below the button, or above it when there is no room below,
 *  so it is never cut off by the page edge or a scrolling table. */
export function ActionMenu({ actions, label = 'More actions', trigger }: { actions: MenuAction[]; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({ visibility: 'hidden' });
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btn.current || !menu.current) return;
    const b = btn.current.getBoundingClientRect();
    const h = menu.current.offsetHeight;
    const w = menu.current.offsetWidth;
    const gap = 4;
    const below = window.innerHeight - b.bottom - gap;
    const top = below >= h || b.top - gap < h ? Math.min(b.bottom + gap, Math.max(gap, window.innerHeight - h - gap)) : b.top - gap - h;
    const left = Math.min(Math.max(gap, b.right - w), window.innerWidth - w - gap);
    setPlace({ position: 'fixed', top, left, right: 'auto' });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    // A fixed list would drift away from its button when the page scrolls: close it instead.
    const onMove = (e: Event) => {
      if (!(e.target instanceof Node && menu.current?.contains(e.target))) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={box}>
      <button
        ref={btn}
        type="button"
        className="ib"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setPlace({ visibility: 'hidden' });
          setOpen((o) => !o);
        }}
      >
        {trigger ?? <Icon name="more" />}
      </button>
      {open && (
        <div className="menu" role="menu" ref={menu} style={place}>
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
