import type { ReactNode } from 'react';
import { Icon, type IconName } from '../icon/Icon';

export const PLANNED_TIP = 'Planned for a later phase';

/** Small "Planned" chip for later-phase features. */
export function PlannedChip({ text = 'Planned' }: { text?: string }) {
  return <span className="soon">{text}</span>;
}

/**
 * A later-phase action: visible, dimmed and disabled, so it can never be triggered.
 * variant "cb" = command-bar button, "btn" = normal button.
 */
export function PlannedButton({ icon, children, variant = 'cb' }: { icon?: IconName; children: ReactNode; variant?: 'cb' | 'btn' }) {
  return (
    <button type="button" className={`${variant === 'btn' ? 'btn o' : 'cb'} planned`} disabled title={PLANNED_TIP} aria-disabled="true">
      {icon && <Icon name={icon} />}
      {children}
      <PlannedChip />
    </button>
  );
}
