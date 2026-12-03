import { http, useMocks } from './client';
import { mockJobDescriptions } from './mock/mockJobDescriptions';
import type { JdFile, JdListItem, JobDescription, SaveJobDescriptionRequest } from './types';

/*
  Job Description API (backend: Nandakishore)
  GET  /api/job-descriptions                               -> JdListItem[]
  GET  /api/requisitions/{requisitionId}/job-description   -> JobDescription
  PUT  /api/requisitions/{requisitionId}/job-description   <- SaveJobDescriptionRequest -> JobDescription
  POST /api/requisitions/{requisitionId}/job-description/file  (multipart, field "file") -> JdFile
  The server applies the recruiter data scope (a recruiter sees only their own requisitions).
*/
const live = {
  list: () => http.get<JdListItem[]>('/job-descriptions'),
  get: (requisitionId: number) =>
    http.get<JobDescription>(`/requisitions/${requisitionId}/job-description`),
  save: (requisitionId: number, body: SaveJobDescriptionRequest) =>
    http.put<JobDescription>(`/requisitions/${requisitionId}/job-description`, body),
  uploadFile: (requisitionId: number, file: File) =>
    http.postFile<JdFile>(`/requisitions/${requisitionId}/job-description/file`, file),
};

export const jobDescriptionsApi = useMocks ? mockJobDescriptions : live;
