import type { IconName } from '../shared/components/icon/Icon';
import type { Role } from '../shared/models/common';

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
      { label: 'My requisitions', hrLabel: 'Requisitions', icon: 'briefcase', path: '/requisitions' },
      { label: 'Screening & calling', icon: 'phone', path: '/screening-calling' },
      { label: 'Interview pipeline', icon: 'kanban', path: '/interview-pipeline' },
      { label: 'Job descriptions', icon: 'file-text', path: '/job-descriptions' },
      { label: 'Add candidate', icon: 'user-plus', path: '/add-candidate' },
    ],
  },
  {
    title: 'Hiring',
    items: [
      { label: 'Approvals', icon: 'badge-check', planned: true, roles: HR },
      { label: 'Offer letters', icon: 'file-signature', planned: true },
    ],
  },
  { title: 'Administration', items: [{ label: 'Users & roles', icon: 'shield-user', planned: true, roles: HR }] },
];

export const visibleSections = (role: Role | undefined): NavSection[] =>
  navSections
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.roles || (role !== undefined && i.roles.includes(role))) }))
    .filter((s) => s.items.length > 0);
