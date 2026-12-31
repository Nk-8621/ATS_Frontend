/* Interview Management API contracts (Ats.Api - InterviewsController). Times are India local "yyyy-MM-ddTHH:mm:ss". */

/** Held = recorded as held by the recruiter or HR Manager; scorecards can then be added. */
export type InterviewStatus = 'Scheduled' | 'Held' | 'Completed' | 'Cancelled' | 'NoShow';
export type InterviewMode = 'Online' | 'Offline' | 'Telephonic';
export type RoundType = 'Technical' | 'Managerial' | 'HR' | 'Client';
/** HR's feedback form (23 Dec). */
export type Recommendation = 'Strongly Recommend' | 'Recommend' | 'Not Recommend';
/** Feedback given before 23 Dec keeps these values. */
export type LegacyRecommendation = 'Selected' | 'Further round' | 'On hold' | 'Rejected';

export interface PanelMember {
  interviewerId: number;
  fullName: string;
  title: string | null;
  isLead: boolean;
  submitted: boolean;
}

export interface InterviewListItem {
  interviewId: number;
  applicationId: number;
  candidateId: number;
  candidateName: string;
  experienceYrs: number;
  currentCompany: string | null;
  requisitionId: number;
  reqCode: string;
  title: string;
  recruiterUserId: number;
  recruiterName: string;
  candidateStage: string | null;
  stageId: number;
  roundName: string;
  roundType: RoundType;
  scheduledAt: string;
  durationMin: number;
  mode: InterviewMode;
  platform: string | null;
  meetingLink: string | null;
  location: string | null;
  contactPhone: string | null;
  status: InterviewStatus;
  rescheduleCount: number;
  outcome: Recommendation | LegacyRecommendation | null;
  averageRating: number | null;
  cancelReason: string | null;
  cancelledOn: string | null;
  panel: PanelMember[];
}

export interface Criterion {
  name: string;
  hint: string | null;
  isRoleSpecific: boolean;
}

export interface Rating {
  criterion: string;
  isRoleSpecific: boolean;
  rating: number;
}

export interface Scorecard {
  interviewerId: number;
  interviewerName: string;
  overallRating: number;
  recommendation: Recommendation | LegacyRecommendation;
  strengths: string;
  improvements: string | null;
  comments: string;
  recordedByName: string;
  recordedOn: string;
  ratings: Rating[];
}

export interface InterviewEvent {
  eventType: 'Scheduled' | 'Rescheduled' | 'Edited' | 'Held' | 'Cancelled' | 'NoShow' | 'Feedback';
  details: string;
  createdByName: string;
  createdOn: string;
}

export interface InterviewCandidate {
  mobile: string;
  email: string;
  location: string | null;
  qualification: string | null;
  ctcLpa: number | null;
  expectedCtcLpa: number | null;
  noticePeriod: string | null;
  sourceName: string;
  appliedOn: string;
  hireType: string;
  clientName: string | null;
  requisitionLocation: string;
  hasResume: boolean;
  hasPan: boolean;
  /** The requisition's JD file name, if attached (sent to the candidate with the invite). */
  jdFileName?: string | null;
  /** In notice period: the last working day ("2027-01-15"). */
  lastWorkingDay?: string | null;
}

export interface InterviewDetail extends InterviewListItem {
  candidateNote: string | null;
  panelNote: string | null;
  scheduledByName: string;
  candidate: InterviewCandidate;
  criteria: Criterion[];
  scorecards: Scorecard[];
  events: InterviewEvent[];
  otherRounds: InterviewListItem[];
}

export interface Interviewer {
  interviewerId: number;
  fullName: string;
  title: string | null;
  department: string | null;
  /** False for a panel member who was removed (the panel list shows active members only). */
  isActive?: boolean;
  thisWeek: number;
  upcoming: number;
  pendingFeedback: number;
  averageRatingGiven: number | null;
  roundTypes: string[];
}

export interface BusySlot {
  interviewId: number;
  applicationId: number;
  candidateName: string;
  roundName: string;
  start: string;
  end: string;
  interviewerIds: number[];
}

export interface SchedulableCandidate {
  applicationId: number;
  candidateName: string;
  experienceYrs: number;
  noticePeriod: string | null;
  lastWorkingDay?: string | null;
  requisitionId: number;
  reqCode: string;
  title: string;
  clientName: string | null;
  stageName: string;
  nextStageId: number;
  /** Rounds that can be booked as the next step (e.g. Round 1 and Client Round 1). Absent in sample-data mode. */
  nextStageIds?: number[];
  nextRoundName: string;
  lastRoundSummary: string | null;
  mobile: string;
}

/** Body of POST /api/interviews and PUT /api/interviews/{id}. */
export interface SaveInterviewRequest {
  applicationId: number;
  stageId: number;
  roundType: RoundType;
  durationMin: number;
  scheduledAt: string;
  mode: InterviewMode;
  platform: string | null;
  meetingLink: string | null;
  location: string | null;
  contactPhone: string | null;
  candidateNote: string | null;
  panelNote: string | null;
  interviewerIds: number[];
  moveToInterviewScheduled: boolean;
}

export interface AddPanelMemberRequest {
  fullName: string;
  title: string | null;
  department: string | null;
  email: string | null;
}

export interface RescheduleRequest {
  scheduledAt: string;
  durationMin: number;
  reason: string;
  note: string | null;
}

export interface SaveScorecardRequest {
  ratings: { criterion: string; rating: number }[];
  overallRating: number;
  recommendation: Recommendation;
  strengths: string;
  improvements: string | null;
  comments: string;
}
