/* Candidates, KPIs, dashboard and reports API contracts. */
import type { InterviewListItem } from './interviews';

export interface CandidateListItem {
  applicationId: number;
  candidateId: number;
  fullName: string;
  mobile: string;
  email: string;
  experienceYrs: number;
  currentCompany: string | null;
  location: string | null;
  ctcLpa: number | null;
  expectedCtcLpa: number | null;
  noticePeriod: string | null;
  lastWorkingDay?: string | null;
  relevantExperienceYrs?: number | null;
  primarySkills?: string | null;
  secondarySkills?: string | null;
  preferredLocation?: string | null;
  alternateMobile?: string | null;
  yearOfPassing?: number | null;
  sourceName: string;
  requisitionId: number;
  reqCode: string;
  title: string;
  recruiterUserId: number;
  recruiterName: string;
  callStatus: string;
  screeningStatus: string;
  stageId: number | null;
  stageName: string | null;
  atsScore: number | null;
  callbackAt: string | null;
  kekaPushedOn: string | null;
  createdOn: string;
  /** Always false in lists: deleted candidates are left out by the API. */
  isDeleted?: boolean;
}

/** GET /api/candidates/{applicationId}: the candidate record page. */
export interface CandidateDetail extends CandidateListItem {
  qualification: string | null;
  hireType: string;
  clientName: string | null;
  requisitionLocation: string;
  requisitionStatus: string;
  resume: { documentId: number; fileName: string } | null;
  pan: { documentId: number; fileName: string } | null;
}

/** One event of a candidate's complete track. At is India local time. */
export interface TrackEvent {
  kind: 'profile' | 'call' | 'screening' | 'stage' | 'interview' | 'ats' | 'keka';
  title: string;
  details: string | null;
  byName: string;
  at: string;
}

export interface KpiValue {
  kpiCode: string;
  name: string;
  target: number | null;
  actual: number;
}

export interface RecruiterKpi {
  recruiterUserId: number;
  recruiterName: string;
  kpis: KpiValue[];
}

export interface CountItem {
  label: string;
  count: number;
}

export interface RecruiterSummary {
  recruiterUserId: number;
  recruiterName: string;
  openRequisitions: number;
  profiles: number;
  shortlisted: number;
  interviewing: number;
  offered: number;
  joined: number;
}

export interface Dashboard {
  openRequisitions: number;
  openPositions: number;
  activeCandidates: number;
  toCall: number;
  callbacksDue: number;
  interviewsToday: number;
  pendingFeedback: number;
  offersOut: number;
  joinedThisMonth: number;
  funnel: CountItem[];
  upcomingInterviews: InterviewListItem[];
  callbacksToday: CandidateListItem[];
  byRecruiter: RecruiterSummary[];
}

export interface Report {
  from: string;
  to: string;
  funnel: CountItem[];
  bySource: { sourceName: string; profiles: number; shortlisted: number; interviewed: number; joined: number }[];
  byRequisition: {
    requisitionId: number;
    reqCode: string;
    title: string;
    recruiterName: string;
    status: string;
    openings: number;
    profiles: number;
    shortlisted: number;
    interviewed: number;
    offered: number;
    joined: number;
    ageDays: number;
  }[];
  interviews: { roundName: string; scheduled: number; completed: number; cancelled: number; noShow: number; selected: number; rejected: number }[];
  byRecruiter: RecruiterSummary[];
}

export interface TimelineItem {
  area: string;
  action: string;
  summary: string;
  changedByName: string;
  changedOn: string;
}

/** GET /api/nav-counts: numbers shown next to the left-menu items. */
export interface NavCounts {
  requisitions: number;
  screening: number;
  pipeline: number;
  pendingFeedback: number;
  onboarding: number;
  missingJd: number;
}
