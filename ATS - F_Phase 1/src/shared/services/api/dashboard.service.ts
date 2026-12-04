import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { RecruiterDashboard } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockDelay } from './mock/mockStore';

/*
  Recruiter Dashboard API - built by Sameer (task T24). Not implemented here.
  GET /api/dashboard/recruiter -> RecruiterDashboard (scoped to the logged-in recruiter)
  In mock mode the page shows its empty state until the API is ready.
*/
function emptyDashboard(): RecruiterDashboard {
  return {
    asOfDate: new Date().toISOString().slice(0, 10),
    dailyCallTarget: 40,
    kpis: {
      openRequisitions: 0,
      profiles: 0,
      callsToday: 0,
      connected: 0,
      shortlisted: 0,
      interviews: 0,
      selected: 0,
      offered: 0,
    },
    funnel: [],
  };
}

export const dashboardService = {
  async getRecruiterDashboard(): Promise<RecruiterDashboard> {
    if (environment.useMocks) {
      await mockDelay();
      return emptyDashboard();
    }
    return httpService.get<RecruiterDashboard>(apis.recruiterDashboard);
  },
};
