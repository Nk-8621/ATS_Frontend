import type { ReactElement } from 'react';
import JobDescriptionsPage from '../pages/job-descriptions/JobDescriptionsPage';
import RecruiterDashboardPage from '../pages/recruiter-dashboard/RecruiterDashboardPage';
import RequisitionsPage from '../pages/requisitions/RequisitionsPage';
import ScreeningCalling from '../pages/ScreeningCalling/ScreeningCalling';

export interface AppRoute {
  path: string;
  label: string; // tab text in the header
  element: ReactElement;
}

/**
 * Pages and their URLs (same idea as the company project's app/app.routes.ts).
 * Only the pages in scope so far; add a line here when a new screen starts.
 */
export const appRoutes: AppRoute[] = [
  { path: '/dashboard', label: 'Dashboard', element: <RecruiterDashboardPage /> },
  { path: '/requisitions', label: 'Requisitions', element: <RequisitionsPage /> },
  { path: '/job-descriptions', label: 'Job Descriptions', element: <JobDescriptionsPage /> },
  {
    path: '/screening-calling',
    label: 'Screening & Calling',
    element: <ScreeningCalling />
  }
];

export const defaultRoute = '/dashboard';
