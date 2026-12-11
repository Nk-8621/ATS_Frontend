import type { ReactElement } from 'react';
import AddCandidatePage from '../pages/add-candidate/AddCandidatePage';
import InterviewPipelinePage from '../pages/interview-pipeline/InterviewPipelinePage';
import JobDescriptionsPage from '../pages/job-descriptions/JobDescriptionsPage';
import RecruiterDashboardPage from '../pages/recruiter-dashboard/RecruiterDashboardPage';
import RequisitionsPage from '../pages/requisitions/RequisitionsPage';
import ScreeningCalling from '../pages/ScreeningCalling/ScreeningCalling';

export interface AppRoute {
  path: string;
  element: ReactElement;
}

/**
 * Pages and their URLs (same idea as the company project's app/app.routes.ts).
 * The left navigation (app.nav.ts) links to these paths.
 */
export const appRoutes: AppRoute[] = [
  { path: '/dashboard', element: <RecruiterDashboardPage /> },
  { path: '/requisitions', element: <RequisitionsPage /> },
  { path: '/screening-calling', element: <ScreeningCalling /> },
  { path: '/interview-pipeline', element: <InterviewPipelinePage /> },
  { path: '/add-candidate', element: <AddCandidatePage /> },
  { path: '/job-descriptions', element: <JobDescriptionsPage /> },
];

export const defaultRoute = '/dashboard';
