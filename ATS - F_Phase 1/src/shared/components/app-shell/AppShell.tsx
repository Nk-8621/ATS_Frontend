import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { visibleSections } from '../../../app/app.nav';
import { environment } from '../../../environments/environment';
import type { NavCounts } from '../../models/insights';
import { insightsService } from '../../services/api/insights.service';
import { useCurrentUser } from '../../services/common/CurrentUserContext';
import { Avatar } from '../avatar/Avatar';
import DevUserSwitcher from '../dev-user-switcher/DevUserSwitcher';
import { Icon } from '../icon/Icon';
import { PlannedChip, PLANNED_TIP } from '../planned/Planned';

/** Suite bar on top, role-based navigation on the left, the page on the right (Concept 02 layout). */
export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  const [collapsed, setCollapsed] = useState(false);
  const isHr = user?.role === 'HR Manager';
  const { pathname } = useLocation();
  const [counts, setCounts] = useState<NavCounts | null>(null);

  // Menu counts are refreshed on every page change, so they follow the work done on the page before.
  useEffect(() => {
    if (!user) return;
    let live = true;
    insightsService
      .navCounts()
      .then((c) => live && setCounts(c))
      .catch(() => live && setCounts(null));
    return () => {
      live = false;
    };
  }, [user, pathname]);

  return (
    <div className="app">
      <header className="suite">
        <button type="button" className="sb-btn" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed((c) => !c)}>
          <Icon name="menu" size={20} />
        </button>
        <div className="brand">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <rect width="22" height="22" rx="5" fill="#0F6CBD" />
            <path d="M15.6 7.2A5.4 5.4 0 1 0 15.6 14.8" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </svg>
          <b>CarbyneTech</b>
          <span>Talent Acquisition</span>
        </div>
        <label className="gsearch planned" title={PLANNED_TIP}>
          <Icon name="search" />
          <input placeholder="Search candidates, requisitions" disabled aria-label="Search (planned)" />
          <PlannedChip />
        </label>
        <span className="sp" />
        {environment.useMocks && <span className="proto-chip">Sample data mode</span>}
        <div className="rolechip">
          <DevUserSwitcher />
        </div>
        <button type="button" className="sb-btn planned" disabled title={PLANNED_TIP} aria-label="Notifications (planned)">
          <Icon name="bell" size={18} />
        </button>
        {user && (
          <div className="me">
            <div className="t">
              <b>{user.fullName}</b>
              <small>{user.role}</small>
            </div>
            <Avatar name={user.fullName} size="md" />
          </div>
        )}
      </header>
      <div className="shell">
        <nav className={`lnav${collapsed ? ' col' : ''}`} aria-label="Main">
          {visibleSections(user?.role).map((s, i) => (
            <div key={s.title ?? i}>
              {s.title && <div className="nv-h">{s.title}</div>}
              {s.items.map((item) =>
                item.planned || !item.path ? (
                  <button key={item.label} type="button" className="nv planned" disabled title={PLANNED_TIP}>
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                    <PlannedChip />
                  </button>
                ) : (
                  <NavLink key={item.path} to={item.path} className={({ isActive }) => `nv${isActive ? ' on' : ''}`} title={item.label}>
                    <Icon name={item.icon} size={18} />
                    <span>{isHr && item.hrLabel ? item.hrLabel : item.label}</span>
                    {item.count && counts && counts[item.count] > 0 && <span className="nct num">{counts[item.count]}</span>}
                  </NavLink>
                ),
              )}
            </div>
          ))}
          <div className="legend-foot">
            <PlannedChip /> <span>= later phase, not clickable</span>
          </div>
        </nav>
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
