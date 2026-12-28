
import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import { ApiError } from '../../models/api-error';
import type {
  AddPanelMemberRequest,
  BusySlot,
  Criterion,
  InterviewDetail,
  InterviewListItem,
  Interviewer,
  RescheduleRequest,
  SaveInterviewRequest,
  SaveScorecardRequest,
  SchedulableCandidate,
} from '../../models/interviews';
import { httpService } from '../http/http.service';
import { mockDelay } from './mock/mockStore';

/*
  Interview Management API (Ats.Api - InterviewsController)

  GET  /api/interviews[?from=&to=&recruiterUserId=&applicationId=] -> InterviewListItem[]
  GET  /api/interviews/{id}                                  -> InterviewDetail
  GET  /api/interviews/schedulable                           -> SchedulableCandidate[]
  GET  /api/interviews/busy?date=yyyy-MM-dd                  -> BusySlot[]
  GET  /api/interviews/criteria?roundType=&applicationId=    -> Criterion[]
  GET  /api/interview-panel                                  -> Interviewer[]

  POST /api/interview-panel             <- AddPanelMemberRequest -> Interviewer
  POST /api/interviews                  <- SaveInterviewRequest  -> InterviewDetail
  PUT  /api/interviews/{id}             <- SaveInterviewRequest  -> InterviewDetail
  POST /api/interviews/{id}/reschedule  <- RescheduleRequest     -> InterviewDetail
  POST /api/interviews/{id}/cancel      <- { reason, noShow }    -> InterviewDetail
  PUT  /api/interviews/{id}/scorecards/{interviewerId}
                                       <- SaveScorecardRequest  -> InterviewDetail

  Sample data mode has no interview data: lists are empty and changes are refused.
*/

const qs = (params: Record<string, string | number | undefined | null>) => {
  const q = new URLSearchParams();

  Object.entries(params).forEach(([k, v]) =>
    v !== undefined && v !== null && v !== '' && q.set(k, String(v)),
  );

  const s = q.toString();
  return s ? `?${s}` : '';
};

const live = {
  list: (filters: {
    from?: string;
    to?: string;
    recruiterUserId?: number;
    applicationId?: number;
  } = {}) =>
    httpService.get<InterviewListItem[]>(`${apis.interviews}${qs(filters)}`),

  get: (interviewId: number) =>
    httpService.get<InterviewDetail>(apis.interview(interviewId)),

  schedulable: () =>
    httpService.get<SchedulableCandidate[]>(apis.interviewSchedulable),

  busy: (date: string) =>
    httpService.get<BusySlot[]>(`${apis.interviewBusy}${qs({ date })}`),

  criteria: (roundType: string, applicationId: number) =>
    httpService.get<Criterion[]>(
      `${apis.interviewCriteria}${qs({ roundType, applicationId })}`,
    ),

  panel: () =>
    httpService.get<Interviewer[]>(apis.interviewPanel),


  addPanelMember: (body: AddPanelMemberRequest) =>
    httpService.post<Interviewer>(apis.interviewPanel, body),
 
deletePanelMember: (interviewerId: number) =>
  httpService.delete<void>(
    `${apis.interviewPanel}/${interviewerId}`,
  ),
  schedule: (body: SaveInterviewRequest) =>
    httpService.post<InterviewDetail>(apis.interviews, body),

  update: (interviewId: number, body: SaveInterviewRequest) =>
    httpService.put<InterviewDetail>(apis.interview(interviewId), body),

  reschedule: (interviewId: number, body: RescheduleRequest) =>
    httpService.post<InterviewDetail>(
      apis.interviewReschedule(interviewId),
      body,
    ),

  cancel: (interviewId: number, reason: string, noShow: boolean) =>
    httpService.post<InterviewDetail>(
      apis.interviewCancel(interviewId),
      { reason, noShow },
    ),

  /** Record that the interview took place, so feedback can be added. */
  markHeld: (interviewId: number) =>
    httpService.post<InterviewDetail>(apis.interviewHeld(interviewId), {}),

  saveScorecard: (
    interviewId: number,
    interviewerId: number,
    body: SaveScorecardRequest,
  ) =>
    httpService.put<InterviewDetail>(
      apis.interviewScorecard(interviewId, interviewerId),
      body,
    ),
};

const unavailable = async (): Promise<never> => {
  await mockDelay();
  throw new ApiError(
    400,
    'Interviews need the API. Sample data mode has no interview data.',
  );
};

const empty = async <T,>(): Promise<T[]> => {
  await mockDelay();
  return [];
};

const mock: typeof live = {
  list: empty,
  get: unavailable,
  schedulable: empty,
  busy: empty,
  criteria: empty,
  panel: empty,
  addPanelMember: unavailable,
  deletePanelMember: unavailable,
  schedule: unavailable,
  update: unavailable,
  reschedule: unavailable,
  cancel: unavailable,
  markHeld: unavailable,
  saveScorecard: unavailable,
};

export const interviewsService = environment.useMocks ? mock : live;
