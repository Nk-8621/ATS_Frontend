import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { GenerateAtsScoresResponse } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockAtsScores } from './mock/mockProfiles';

/*
  ATS score API (Ats.Api - AtsScoresController)
  POST /api/ats-scores/generate  <- { applicationIds: number[] } -> GenerateAtsScoresResponse
  Candidates already being scored, without a resume, or on a requisition without a JD are skipped with the reason.
  The score itself is returned with each profile (CandidateProfile.atsScore).
  The Data Science app uses /api/ats-scoring/* with an API key; the frontend never calls those.
*/
const live = {
  generate: (applicationIds: number[]) =>
    httpService.post<GenerateAtsScoresResponse>(apis.atsScoresGenerate, { applicationIds }),
};

export const atsScoresService = environment.useMocks ? mockAtsScores : live;
