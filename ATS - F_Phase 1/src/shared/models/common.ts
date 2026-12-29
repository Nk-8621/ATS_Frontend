/* Shared API contracts. Field names match the JSON the .NET API returns (camelCase). */

export type HireType = 'Internal' | 'Client';

/* ---------- Job Descriptions (Nandakishore) ---------- */

/** One row of GET /api/job-descriptions (requisitions the user can see, with JD status). */
export interface JdListItem {
  requisitionId: number;
  reqCode: string;
  title: string;
  recruiterName: string;
  hireType: HireType;
  clientName: string | null;
  openings: number;
  hasJd: boolean;
  jdFileName: string | null;
  location?: string;
  status?: string;
  /** How many of the six JD fields are filled. */
  filledFields?: number;
}

export interface JdFile {
  documentId: number;
  fileName: string;
}

/** POST /api/job-descriptions/extract: Key skills and Roles & responsibilities read from a JD file (nothing saved). */
export interface JdExtract {
  keySkills: string | null;
  responsibilities: string | null;
  foundFields: string[];
  hasText: boolean;
}

/** GET /api/requisitions/{requisitionId}/job-description. JD fields are null when no JD exists yet. */
export interface JobDescription {
  requisitionId: number;
  reqCode: string;
  title: string;
  hireType: HireType;
  clientName: string | null;
  experienceRequired: string | null;
  qualification: string | null;
  budgetRange: string | null;
  noticePeriod: string | null;
  keySkills: string | null;
  responsibilities: string | null;
  jdFile: JdFile | null;
}

/** Body of PUT /api/requisitions/{requisitionId}/job-description (creates or updates). */
export interface SaveJobDescriptionRequest {
  hireType: HireType;
  clientName: string | null;
  experienceRequired: string | null;
  qualification: string | null;
  budgetRange: string | null;
  noticePeriod: string | null;
  keySkills: string | null;
  responsibilities: string | null;
}

/** POST /api/job-descriptions ("Add new"): creates REQ-10x with this role name and its JD in one save. */
export interface CreateJobDescriptionRequest extends SaveJobDescriptionRequest {
  title: string; // role name
  location: string;
  openings: number;
  recruiterUserId?: number; // required for the HR Manager
}

/* ---------- Profiles (Nandakishore) ---------- */

/** An attached file (resume, PAN copy). */
export interface DocumentFile {
  documentId: number;
  fileName: string;
}

/** One candidate profile on a requisition: GET /api/requisitions/{requisitionId}/profiles */
/** POST /api/resume-extract: details read from a resume (null = not found). Nothing is saved. */
export interface ResumeExtract {
  fullName: string | null;
  mobile: string | null;
  email: string | null;
  experienceYrs: number | null;
  ctcLpa: number | null;
  expectedCtcLpa: number | null;
  noticePeriod: string | null;
  currentCompany: string | null;
  location: string | null;
  qualification: string | null;
  skills: string | null;
  yearOfPassing: number | null;
  foundFields: string[];
  hasText: boolean;
}

export interface CandidateProfile {
  applicationId: number;
  candidateId: number;
  requisitionId: number;
  fullName: string;
  mobile: string; // 10 digits
  email: string;
  experienceYrs: number;
  location: string | null;
  qualification: string | null;
  ctcLpa: number | null;
  /** New in the Phase 1 database (ATS_Phase1_NK); absent from older APIs. */
  currentCompany?: string | null;
  expectedCtcLpa?: number | null;
  noticePeriod?: string | null;
  lastWorkingDay?: string | null;
  relevantExperienceYrs?: number | null;
  primarySkills?: string | null;
  secondarySkills?: string | null;
  preferredLocation?: string | null;
  alternateMobile?: string | null;
  yearOfPassing?: number | null;
  sourceId: number;
  sourceName: string;
  resume: DocumentFile | null;
  pan: DocumentFile | null;
  createdOn: string; // ISO, UTC
  /** Latest ATS score state; null if never requested. */
  atsScore?: AtsScore | null;
  /** Only on add: the person was already saved (same mobile or email), so their saved profile was added (29 Dec). */
  existingProfile?: boolean;
  /** Only on add of an existing profile: the other requisitions they are on. */
  otherRequisitions?: string[] | null;
}

/* ---------- ATS score (Nandakishore) ---------- */

export type AtsScoreStatus = 'Pending' | 'Processing' | 'Done' | 'Failed';

/** ATS score of a candidate against the requisition's JD (worked out by the Data Science scoring app). */
export interface AtsScore {
  applicationId: number;
  /** Latest request. */
  status: AtsScoreStatus;
  requestedOn: string; // ISO, UTC
  failReason: string | null;
  /** From the latest completed request (kept while a re-score runs). Null if never scored. */
  score: number | null;
  matchedSkills: string[];
  scoredOn: string | null; // ISO, UTC
  /** The resume or JD changed after this score was made. */
  isOutdated: boolean;
}

export interface GenerateAtsScoresResponse {
  queued: number;
  skipped: { applicationId: number; candidateName: string; reason: string }[];
  scores: AtsScore[];
}

/** Body of POST /profiles (add) and PUT /profiles/{candidateId} (edit). */
export interface SaveProfileRequest {
  fullName: string;
  mobile: string;
  email: string;
  experienceYrs: number;
  location: string | null;
  qualification: string | null;
  ctcLpa: number | null;
  sourceId: number;
  currentCompany: string | null;
  expectedCtcLpa: number | null;
  noticePeriod: string | null;
  /** Required with "In notice period" ("2027-01-15"); null otherwise. */
  lastWorkingDay: string | null;
  relevantExperienceYrs: number | null;
  primarySkills: string | null;
  secondarySkills: string | null;
  preferredLocation: string | null;
  alternateMobile: string | null;
  yearOfPassing: number | null;
}

/** GET /api/candidate-sources */
export interface CandidateSource {
  sourceId: number;
  name: string;
}

/* ---------- Interview Pipeline (Nandakishore) ---------- */

/** A stage for the dropdown: GET /api/pipeline-stages */
export interface PipelineStage {
  stageId: number;
  name: string;
  isInterviewRound: boolean; // Round 1, Client Round 1, Round 2, Client Round 2, HR Round
  /** Pipeline step; paired stages (e.g. Round 1 and Client Round 1) share it. Absent in sample-data mode. */
  sortOrder?: number;
}

/** One interview round of a candidate. */
export interface InterviewRound {
  /** Id of the interview (absent in sample-data mode). */
  interviewId?: number;
  stageId: number; // 4 = Round 1, 5 = Round 2, 6 = HR Round
  roundName: string;
  scheduledAt: string; // India local date-time, e.g. "2026-12-10T11:00:00"
  feedback: string | null;
  /** Scheduled, Completed, Cancelled or NoShow (absent in sample-data mode). */
  status?: string;
  /** Panel result once Completed: Selected, Further round, On hold or Rejected. */
  outcome?: string | null;
}

/** One shortlisted candidate: GET /api/pipeline */
export interface PipelineItem {
  applicationId: number;
  candidateId: number;
  candidateName: string;
  mobile: string;
  email: string;
  requisitionId: number;
  reqCode: string;
  title: string;
  recruiterUserId: number;
  recruiterName: string;
  stageId: number;
  stageName: string;
  /** Client the profile was sent to (Client Submitted and the client rounds). */
  submittedToClient?: string | null;
  /** The requisition's client, used to prefill the client name. */
  requisitionClientName?: string | null;
  /** False when the requisition is an in-house hire: Client Submitted and the client rounds are not offered (23 Dec). */
  isClientHire?: boolean;
  /** The day the profile was sent to the client ("2026-12-24"): Client Submitted, or after internal Round 1 / Round 2. */
  submittedToClientOn?: string | null;
  interviews: InterviewRound[];
}

/** PUT /api/pipeline/{applicationId}/interviews/{stageId} */
export interface SaveInterviewRequest {
  scheduledAt: string; // "2026-12-10T11:00"
  feedback: string | null;
}

/* ---------- Recruiter Dashboard (API owned by Sameer, T24) ---------- */

export interface DashboardKpis {
  openRequisitions: number;
  profiles: number;
  callsToday: number;
  connected: number;
  shortlisted: number;
  interviews: number;
  selected: number;
  offered: number;
}

/** Cumulative funnel: a candidate counts at every stage they have reached. */
export interface FunnelRow {
  requisitionId: number;
  reqCode: string;
  title: string;
  openings: number;
  profiles: number;
  screened: number;
  called: number;
  scheduled: number;
  selected: number;
  offered: number;
  onboarded: number;
  rejected: number;
}

/** GET /api/dashboard/recruiter - scoped to the logged-in recruiter. */
export interface RecruiterDashboard {
  asOfDate: string; // yyyy-MM-dd
  dailyCallTarget: number;
  kpis: DashboardKpis;
  funnel: FunnelRow[];
}

/* ---------- Users ---------- */

export type Role = 'Recruiter' | 'HR Manager';

/** GET /api/auth/me, GET /api/users/recruiters, GET /api/dev/users */
export interface UserSummary {
  userId: number;
  fullName: string;
  role: Role;
}

/* ---------- Requisitions ---------- */

export type RequisitionStatus = 'Open' | 'On hold' | 'Closed';
export const REQUISITION_STATUSES: RequisitionStatus[] = ['Open', 'On hold', 'Closed'];

/** One row of GET /api/requisitions */
export interface Requisition {
  requisitionId: number;
  reqCode: string;
  title: string;
  location: string;
  openings: number;
  status: RequisitionStatus;
  recruiterUserId: number;
  recruiterName: string;
  createdOn: string; // ISO, UTC
  startDate: string; // "2026-12-07": the day it was created
  endDate: string | null; // the day it was Closed; null while Open / On hold
  /* Filled in by GET /api/requisitions (list screen); absent in sample-data mode. */
  hireType?: HireType;
  clientName?: string | null;
  hasJd?: boolean;
  profiles?: number;
  inInterview?: number; // Interview Scheduled, Round 1, Round 2, HR Round
  offers?: number; // Selected, Offered, Joined
  filled?: number; // Joined
}

/** POST /api/requisitions. recruiterUserId is required for HR Managers; recruiters own what they create. */
export interface CreateRequisitionRequest {
  title: string;
  location: string;
  openings: number;
  recruiterUserId?: number;
}

/* ---------- Errors ---------- */

/** Error body from the API: { code, message, details, errors }. details is sent in Development only. */
export interface ApiErrorBody {
  code?: number;
  message?: string;
  details?: string;
  errors?: Record<string, string[]>;
}

/* ---------- Status tracker (screen: Nandakishore · API: Sameer) ---------- */

/** One candidate on a requisition with all three statuses. */
export interface StatusTrackerRow {
  applicationId: number;
  candidateId: number;
  candidateName: string;
  mobile: string;
  callStatusId: number;
  callStatus: string;
  screeningStatusId: number;
  screeningStatus: string;
  /** Interview / offer stage; null until the candidate is shortlisted. */
  stageId: number | null;
  stageName: string | null;
  /** When the joined candidate was pushed to KEKA for onboarding; null = not pushed. */
  kekaPushedOn: string | null;
}

/** Body of PATCH /status-tracker/{applicationId}: send only the status that changed. */
export interface UpdateTrackerRequest {
  callStatusId?: number;
  screeningStatusId?: number;
  stageId?: number;
}
