import type { IconName } from '../shared/components/icon/Icon';
import type { Role } from '../shared/models/common';
import type { NavCounts } from '../shared/models/insights';

/** One left-navigation entry. A planned entry is shown dimmed and cannot be opened. */
export interface NavItem {
  label: string;
  icon: IconName;
  /** Route path; absent for planned (later phase) items. */
  path?: string;
  /** Label for the HR Manager when it differs (e.g. "Overview" instead of "Dashboard"). */
  hrLabel?: string;
  /** Roles that see the entry; all roles when absent. */
  roles?: Role[];
  planned?: boolean;
  /** Count shown on the right of the entry (from GET /api/nav-counts), when above zero. */
  count?: keyof NavCounts;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

const HR: Role[] = ['HR Manager'];

/** Left navigation, same grouping as the approved prototype. Add an entry here when its screen is built. */
export const navSections: NavSection[] = [
  { items: [{ label: 'Dashboard', hrLabel: 'Overview', icon: 'dashboard', path: '/dashboard' }] },
  {
    title: 'Recruiting',
    items: [
      { label: 'My requisitions', hrLabel: 'Requisitions', icon: 'briefcase', path: '/requisitions', count: 'requisitions' },
      { label: 'Candidates', icon: 'users', path: '/candidates' },
      { label: 'Screening & calling', icon: 'phone', path: '/screening-calling', count: 'screening' },
      { label: 'Interview pipeline', icon: 'kanban', path: '/interview-pipeline', count: 'pipeline' },
      { label: 'Interviews', icon: 'calendar', path: '/interviews', count: 'pendingFeedback' },
      { label: 'Job descriptions', icon: 'file-text', path: '/job-descriptions', count: 'missingJd' },
    ],
  },
  {
    title: 'Hiring',
    items: [
      { label: 'Offers & onboarding', icon: 'user-check', path: '/offers', count: 'onboarding' },
      { label: 'Approvals', icon: 'badge-check', planned: true, roles: HR },
      { label: 'Offer letters', icon: 'file-signature', planned: true },
    ],
  },
  {
    title: 'Insights',
    items: [
      { label: 'My KPIs', hrLabel: 'Recruiter KPIs', icon: 'target', path: '/kpis' },
      { label: 'Reports', icon: 'chart', path: '/reports', roles: HR },
    ],
  },
  { title: 'Administration', items: [{ label: 'Users & roles', icon: 'shield-user', planned: true, roles: HR }] },
];

export const visibleSections = (role: Role | undefined): NavSection[] =>
  navSections
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.roles || (role !== undefined && i.roles.includes(role))) }))
    .filter((s) => s.items.length > 0);
