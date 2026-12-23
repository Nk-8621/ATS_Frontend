import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import type {
  CreateJobDescriptionRequest,
  JdExtract,
  JdFile,
  JdListItem,
  JobDescription,
  SaveJobDescriptionRequest,
} from '../../models/common';
import { httpService } from '../http/http.service';
import { mockJobDescriptions } from './mock/mockJobDescriptions';

/*
  Job Description API (backend: Nandakishore)
  GET  /api/job-descriptions                               -> JdListItem[]
  POST /api/job-descriptions                               <- CreateJobDescriptionRequest -> 201 JobDescription
       ("Add new": creates REQ-10x with the role name and its JD in one save)
  GET  /api/requisitions/{requisitionId}/job-description   -> JobDescription
  PUT  /api/requisitions/{requisitionId}/job-description   <- SaveJobDescriptionRequest -> JobDescription
  POST /api/requisitions/{requisitionId}/job-description/file  (multipart, field "file") -> JdFile
  GET  /api/requisitions/{requisitionId}/job-description/file  -> the JD file (e.g. to send with an interview invite)
  POST /api/job-descriptions/extract                       (multipart, field "file": PDF or DOCX) -> JdExtract (nothing saved)
  The server applies the recruiter data scope (a recruiter sees only their own requisitions).
*/
const live = {
  list: () => httpService.get<JdListItem[]>(apis.jobDescriptions),
  create: (body: CreateJobDescriptionRequest) => httpService.post<JobDescription>(apis.jobDescriptions, body),
  get: (requisitionId: number) =>
    httpService.get<JobDescription>(apis.jobDescription(requisitionId)),
  save: (requisitionId: number, body: SaveJobDescriptionRequest) =>
    httpService.put<JobDescription>(apis.jobDescription(requisitionId), body),
  uploadFile: (requisitionId: number, file: File) =>
    httpService.postFile<JdFile>(apis.jobDescriptionFile(requisitionId), file),
  getFile: (requisitionId: number) => httpService.getFile(apis.jobDescriptionFile(requisitionId)),
  extract: (file: File) => httpService.postFile<JdExtract>(apis.jobDescriptionExtract, file),
};

export const jobDescriptionsService = environment.useMocks ? mockJobDescriptions : live;
