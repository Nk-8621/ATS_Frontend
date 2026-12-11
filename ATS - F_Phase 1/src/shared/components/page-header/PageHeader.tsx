import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../icon/Icon';

export interface Crumb {
  label: string;
  to?: string;
}

/**
 * Top band of every page (Concept 02): breadcrumb, title with a short note, actions on the right,
 * and optional tabs underneath.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  crumbs,
  tabs,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
  /** Tabs (pivots) shown under the title. */
  tabs?: ReactNode;
}) {
  return (
    <div className={`ph${tabs ? ' has-tabs' : ''}`}>
      {crumbs && crumbs.length > 0 && (
        <nav className="bc" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <span key={c.label} className="bc-i">
              {i > 0 && <Icon name="chevron-right" size={12} />}
              {c.to ? <Link to={c.to}>{c.label}</Link> : <span>{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="ph-row">
        <h1>{title}</h1>
        {subtitle && <span className="ph-sub">{subtitle}</span>}
        <div className="sp" />
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {tabs}
    </div>
  );
}
