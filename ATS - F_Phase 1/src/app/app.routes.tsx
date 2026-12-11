import type { ReactElement } from 'react';
import AddCandidatePage from '../pages/add-candidate/AddCandidatePage';
import CandidatePage from '../pages/candidates/CandidatePage';
import CandidatesPage from '../pages/candidates/CandidatesPage';
import InterviewDetailsPage from '../pages/interviews/InterviewDetailsPage';
import InterviewsPage from '../pages/interviews/InterviewsPage';
import KpisPage from '../pages/kpis/KpisPage';
import OffersPage from '../pages/offers/OffersPage';
import ReportsPage from '../pages/reports/ReportsPage';
import InterviewPipelinePage from '../pages/interview-pipeline/InterviewPipelinePage';
import JobDescriptionsPage from '../pages/job-descriptions/JobDescriptionsPage';
import RecruiterDashboardPage from '../pages/recruiter-dashboard/RecruiterDashboardPage';
import RequisitionPage from '../pages/requisitions/RequisitionPage';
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
  { path: '/requisitions/:requisitionId', element: <RequisitionPage /> },
  { path: '/screening-calling', element: <ScreeningCalling /> },
  { path: '/interview-pipeline', element: <InterviewPipelinePage /> },
  { path: '/add-candidate', element: <AddCandidatePage /> },
  { path: '/candidates', element: <CandidatesPage /> },
  { path: '/candidates/:applicationId', element: <CandidatePage /> },
  { path: '/interviews', element: <InterviewsPage /> },
  { path: '/interviews/:interviewId', element: <InterviewDetailsPage /> },
  { path: '/offers', element: <OffersPage /> },
  { path: '/kpis', element: <KpisPage /> },
  { path: '/reports', element: <ReportsPage /> },
  { path: '/job-descriptions', element: <JobDescriptionsPage /> },
];

export const defaultRoute = '/dashboard';
