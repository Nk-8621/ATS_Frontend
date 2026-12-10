import type { ReactNode } from 'react';

/**
 * Top of every page: title, a one-line note (who is signed in / what is shown) and,
 * on the right, the page's filters or main actions. Keeps the same gap and alignment
 * on every screen.
 */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="mu">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
