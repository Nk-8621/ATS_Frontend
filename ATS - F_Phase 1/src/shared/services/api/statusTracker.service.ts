import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { StatusTrackerRow, UpdateTrackerRequest } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockStatusTracker } from './mock/mockStatusTracker';

/*
  Status tracker API (backend: Sameer) - the screen expects:
  GET   /api/requisitions/{requisitionId}/status-tracker    -> StatusTrackerRow[] (active candidates on the requisition)
  PATCH /api/status-tracker/{applicationId}                 <- UpdateTrackerRequest (only the changed status) -> StatusTrackerRow
        Rules (same as the prototype):
          - stage set: any stage other than Shortlisted/Rejected makes screening Shortlisted; Not called -> Connected
          - screening Rejected -> stage Rejected; screening changed from Rejected -> stage back to Shortlisted
          - screening Shortlisted while Not called -> Connected
        No stage yet is shown as Shortlisted (the first stage).
  POST  /api/status-tracker/{applicationId}/push-to-keka    -> StatusTrackerRow (only when the stage is Joined)
  Recruiters: own requisitions only; HR Manager: all. Overall status and counts are worked out on screen.
*/
const live = {
  list: (requisitionId: number) => httpService.get<StatusTrackerRow[]>(apis.statusTracker(requisitionId)),
  update: (applicationId: number, body: UpdateTrackerRequest) =>
    httpService.patch<StatusTrackerRow>(apis.statusTrackerRow(applicationId), body),
  pushToKeka: (applicationId: number) => httpService.post<StatusTrackerRow>(apis.statusTrackerKeka(applicationId), {}),
};

export const statusTrackerService = environment.useMocks ? mockStatusTracker : live;
