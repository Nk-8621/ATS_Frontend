
import { apis } from '../../constants/apiCodes';
import type {
  ScreeningResponse,
  UpdateScreeningRequest
} from '../../models/screnningscalling';
import { httpService } from '../http/http.service';

const live = {
  // Get screening details
  list: (
    requisitionId?: number,
    recruiterUserId?: number
  ): Promise<ScreeningResponse[]> => {

    const params = new URLSearchParams();

    if (requisitionId !== undefined) {
      params.append('requisitionId', String(requisitionId));
    }

    if (recruiterUserId !== undefined) {
      params.append('recruiterUserId', String(recruiterUserId));
    }

    const query = params.toString();

    const url = query
      ? `${apis.screeningCalling}?${query}`
      : apis.screeningCalling;

    return httpService.get<ScreeningResponse[]>(url);
  },

  // Update screening details
  update: (body: UpdateScreeningRequest) => {
    return httpService.put<{ message: string }>(
      apis.screeningCalling,
      body
    );
  }
};

export const screeningCallingService = live;
