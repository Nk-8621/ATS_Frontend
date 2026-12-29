import { environment } from '../../../environments/environment';
import { CALL_STATUSES, SCREENING_STATUSES } from '../../constants/statuses';
import type { StatusTrackerRow, UpdateTrackerRequest } from '../../models/common';
import type { CandidateListItem } from '../../models/insights';
import { insightsService } from './insights.service';
import { mockStatusTracker } from './mock/mockStatusTracker';

/*
  Status tracker (read-only overview, 29 Dec): built on the existing candidates API.
  GET  /api/candidates?requisitionId={id}            -> CandidateListItem[] (active candidates on the requisition)
  POST /api/applications/{applicationId}/keka-pushed -> CandidateListItem (offered / joined only)
  Statuses are changed on Screening & calling and the Interview pipeline, where the stage rules apply.
  Recruiters: own requisitions only; HR Manager: all. Overall status and counts are worked out on screen.
*/
const idOf = (list: readonly { id: number; name: string }[], name: string) => list.find((x) => x.name === name)?.id ?? 0;
const toRow = (c: CandidateListItem): StatusTrackerRow => ({
  applicationId: c.applicationId,
  candidateId: c.candidateId,
  candidateName: c.fullName,
  mobile: c.mobile,
  callStatusId: idOf(CALL_STATUSES, c.callStatus),
  callStatus: c.callStatus,
  screeningStatusId: idOf(SCREENING_STATUSES, c.screeningStatus),
  screeningStatus: c.screeningStatus,
  stageId: c.stageId ?? null,
  stageName: c.stageName ?? null,
  kekaPushedOn: c.kekaPushedOn ?? null,
});

const live = {
  list: async (requisitionId: number) => (await insightsService.candidates({ requisitionId })).map(toRow),
  update: (_applicationId: number, _body: UpdateTrackerRequest): Promise<StatusTrackerRow> =>
    Promise.reject(new Error('Statuses are changed on Screening & calling and the Interview pipeline.')),
  pushToKeka: async (applicationId: number) => toRow(await insightsService.markKekaPushed(applicationId)),
};

export const statusTrackerService = environment.useMocks ? mockStatusTracker : live;
