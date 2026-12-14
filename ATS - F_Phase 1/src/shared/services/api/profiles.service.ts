import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { CandidateProfile, CandidateSource, DocumentFile, ResumeExtract, SaveProfileRequest } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockProfiles } from './mock/mockProfiles';

/*
  Profiles API (Ats.Api - ProfilesController)
  GET  /api/requisitions/{id}/profiles                       -> CandidateProfile[]
  POST /api/requisitions/{id}/profiles                       <- SaveProfileRequest -> 201 CandidateProfile
  PUT  /api/requisitions/{id}/profiles/{candidateId}         <- SaveProfileRequest -> CandidateProfile
  POST /api/requisitions/{id}/profiles/{candidateId}/resume  (multipart, field "file") -> DocumentFile
  POST /api/requisitions/{id}/profiles/{candidateId}/pan     (multipart, field "file") -> DocumentFile
  GET  /api/requisitions/{id}/profiles/{candidateId}/resume  -> the file, inline (to view)
  GET  /api/requisitions/{id}/profiles/{candidateId}/pan     -> the file, inline (to view)
  GET  /api/candidate-sources                                -> CandidateSource[]
  POST /api/resume-extract                                   (multipart, field "file": PDF or DOCX) -> ResumeExtract (nothing saved)
  A mobile or email that already exists is rejected (400 with field errors).
*/
const live = {
  list: (requisitionId: number) => httpService.get<CandidateProfile[]>(apis.profiles(requisitionId)),
  sources: () => httpService.get<CandidateSource[]>(apis.candidateSources),
  add: (requisitionId: number, body: SaveProfileRequest) =>
    httpService.post<CandidateProfile>(apis.profiles(requisitionId), body),
  update: (requisitionId: number, candidateId: number, body: SaveProfileRequest) =>
    httpService.put<CandidateProfile>(apis.profile(requisitionId, candidateId), body),
  uploadResume: (requisitionId: number, candidateId: number, file: File) =>
    httpService.postFile<DocumentFile>(apis.profileResume(requisitionId, candidateId), file),
  uploadPan: (requisitionId: number, candidateId: number, file: File) =>
    httpService.postFile<DocumentFile>(apis.profilePan(requisitionId, candidateId), file),
  getResume: (requisitionId: number, candidateId: number) => httpService.getFile(apis.profileResume(requisitionId, candidateId)),
  getPan: (requisitionId: number, candidateId: number) => httpService.getFile(apis.profilePan(requisitionId, candidateId)),
  extractResume: (file: File) => httpService.postFile<ResumeExtract>(apis.resumeExtract, file),
};

export const profilesService = environment.useMocks ? mockProfiles : live;
