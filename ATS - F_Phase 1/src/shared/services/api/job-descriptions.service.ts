import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type { JdFile, JdListItem, JobDescription, SaveJobDescriptionRequest } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockJobDescriptions } from './mock/mockJobDescriptions';

/*
  Job Description API (backend: Nandakishore)
  GET  /api/job-descriptions                               -> JdListItem[]
  GET  /api/requisitions/{requisitionId}/job-description   -> JobDescription
  PUT  /api/requisitions/{requisitionId}/job-description   <- SaveJobDescriptionRequest -> JobDescription
  POST /api/requisitions/{requisitionId}/job-description/file  (multipart, field "file") -> JdFile
  The server applies the recruiter data scope (a recruiter sees only their own requisitions).
*/
const live = {
  list: () => httpService.get<JdListItem[]>(apis.jobDescriptions),
  get: (requisitionId: number) =>
    httpService.get<JobDescription>(apis.jobDescription(requisitionId)),
  save: (requisitionId: number, body: SaveJobDescriptionRequest) =>
    httpService.put<JobDescription>(apis.jobDescription(requisitionId), body),
  uploadFile: (requisitionId: number, file: File) =>
    httpService.postFile<JdFile>(apis.jobDescriptionFile(requisitionId), file),
};

export const jobDescriptionsService = environment.useMocks ? mockJobDescriptions : live;
