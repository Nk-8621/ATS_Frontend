import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import { ApiError } from '../../models/api-error';
import type { CandidateDetail, CandidateListItem, Dashboard, NavCounts, RecruiterKpi, Report, TimelineItem, TrackEvent } from '../../models/insights';
import type { Requisition } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockDelay } from './mock/mockStore';

/*
  Candidates, KPIs, dashboard, reports and requisition edit / timeline (Ats.Api)
  GET  /api/candidates[?requisitionId=&recruiterUserId=]     -> CandidateListItem[]
  GET  /api/candidates/{applicationId}                       -> CandidateDetail (candidate record page)
  GET  /api/candidates/{applicationId}/track                 -> TrackEvent[] (complete track, newest first)
  POST /api/applications/{applicationId}/keka-pushed         -> CandidateListItem (manual: entered in KEKA)
  DELETE /api/candidates/{applicationId}                     -> 204 (candidate added by mistake; soft delete)
  GET  /api/kpis[?month=yyyy-MM]                             -> RecruiterKpi[]
  PUT  /api/kpis/targets <- { targets: [{ recruiterUserId, kpiCode, targetValue }] } -> RecruiterKpi[]
  GET  /api/dashboard[?recruiterUserId=]                     -> Dashboard
  GET  /api/nav-counts                                       -> NavCounts (left-menu badges)
  GET  /api/reports[?from=&to=&recruiterUserId=]             -> Report
  PUT  /api/requisitions/{id} <- { title, location, openings } -> Requisition
  GET  /api/requisitions/{id}/timeline                       -> TimelineItem[]
  Sample data mode returns empty data and refuses changes.
*/
const qs = (params: Record<string, string | number | undefined | null>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && q.set(k, String(v)));
  const s = q.toString();
  return s ? `?${s}` : '';
};

const live = {
  candidates: (filters: { requisitionId?: number; recruiterUserId?: number } = {}) =>
    httpService.get<CandidateListItem[]>(`${apis.candidates}${qs(filters)}`),
  candidate: (applicationId: number) => httpService.get<CandidateDetail>(apis.candidate(applicationId)),
  track: (applicationId: number) => httpService.get<TrackEvent[]>(apis.candidateTrack(applicationId)),
  markKekaPushed: (applicationId: number) => httpService.post<CandidateListItem>(apis.kekaPushed(applicationId), {}),
  deleteCandidate: (applicationId: number) => httpService.delete<void>(apis.candidate(applicationId)),
  kpis: (month?: string) => httpService.get<RecruiterKpi[]>(`${apis.kpis}${qs({ month })}`),
  saveKpiTargets: (targets: { recruiterUserId: number; kpiCode: string; targetValue: number | null }[]) =>
    httpService.put<RecruiterKpi[]>(apis.kpiTargets, { targets }),
  dashboard: (recruiterUserId?: number) => httpService.get<Dashboard>(`${apis.dashboard}${qs({ recruiterUserId })}`),
  navCounts: () => httpService.get<NavCounts>(apis.navCounts),
  report: (filters: { from?: string; to?: string; recruiterUserId?: number }) => httpService.get<Report>(`${apis.reports}${qs(filters)}`),
  updateRequisition: (requisitionId: number, body: { title: string; location: string; openings: number }) =>
    httpService.put<Requisition>(apis.requisition(requisitionId), body),
  timeline: (requisitionId: number) => httpService.get<TimelineItem[]>(apis.requisitionTimeline(requisitionId)),
};

const unavailable = async (): Promise<never> => {
  await mockDelay();
  throw new ApiError(400, 'This needs the API. Sample data mode cannot save it.');
};
const empty = async <T,>(): Promise<T[]> => {
  await mockDelay();
  return [];
};

const emptyDashboard = (): Dashboard => ({
  openRequisitions: 0, openPositions: 0, activeCandidates: 0, toCall: 0, callbacksDue: 0, interviewsToday: 0,
  pendingFeedback: 0, offersOut: 0, joinedThisMonth: 0, funnel: [], upcomingInterviews: [], callbacksToday: [], byRecruiter: [],
});

const mock: typeof live = {
  navCounts: async () => {
    await mockDelay();
    return { requisitions: 0, screening: 0, pipeline: 0, pendingFeedback: 0, onboarding: 0, missingJd: 0 };
  },
  candidates: empty,
  candidate: unavailable,
  track: empty,
  markKekaPushed: unavailable,
  deleteCandidate: unavailable,
  kpis: empty,
  saveKpiTargets: unavailable,
  dashboard: async () => {
    await mockDelay();
    return emptyDashboard();
  },
  report: async () => {
    await mockDelay();
    return { from: '', to: '', funnel: [], bySource: [], byRequisition: [], interviews: [], byRecruiter: [] };
  },
  updateRequisition: unavailable,
  timeline: empty,
};

export const insightsService = environment.useMocks ? mock : live;
