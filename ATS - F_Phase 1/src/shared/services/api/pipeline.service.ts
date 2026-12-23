import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { PipelineItem, PipelineStage, SaveInterviewRequest } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockPipeline } from './mock/mockPipeline';

/*
  Interview Pipeline API (Ats.Api - PipelineController)
  GET   /api/pipeline[?requisitionId=&recruiterUserId=]          -> PipelineItem[] (shortlisted candidates)
  GET   /api/pipeline-stages                                    -> PipelineStage[]
  PATCH /api/pipeline/stage                                     <- { applicationIds, stageId, clientName? } -> PipelineItem[]
  PUT   /api/pipeline/{applicationId}/interviews/{stageId}      <- SaveInterviewRequest -> PipelineItem
        (stageId 4 = Round 1, 5 = Round 2, 6 = HR Round)
  POST  /api/pipeline/{applicationId}/submit-to-client          <- { clientName } -> PipelineItem
        (after internal Round 1 or Round 2; the next round is then the client's)
*/
const live = {
  list: (filters: { requisitionId?: number; recruiterUserId?: number } = {}) => {
    const q = new URLSearchParams();
    if (filters.requisitionId) q.set('requisitionId', String(filters.requisitionId));
    if (filters.recruiterUserId) q.set('recruiterUserId', String(filters.recruiterUserId));
    const qs = q.toString();
    return httpService.get<PipelineItem[]>(`${apis.pipeline}${qs ? `?${qs}` : ''}`);
  },
  stages: () => httpService.get<PipelineStage[]>(apis.pipelineStages),
  /** clientName is required when moving to Client Submitted. */
  updateStage: (applicationIds: number[], stageId: number, clientName?: string) =>
    httpService.patch<PipelineItem[]>(apis.pipelineStage, { applicationIds, stageId, clientName }),
  saveInterview: (applicationId: number, stageId: number, body: SaveInterviewRequest) =>
    httpService.put<PipelineItem>(apis.pipelineInterview(applicationId, stageId), body),
  submitToClient: (applicationId: number, clientName: string) =>
    httpService.post<PipelineItem>(apis.pipelineSubmitToClient(applicationId), { clientName }),
};

export const pipelineService = environment.useMocks ? mockPipeline : live;
