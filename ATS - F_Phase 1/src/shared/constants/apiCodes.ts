/**
 * All backend API paths in one place (same idea as the company project's shared/constants/apiCodes.ts).
 * Paths are relative to environment.apiBaseUrl (/api).
 */
export const apis = {
  // Users
  currentUser: '/auth/me',
  recruiters: '/users/recruiters',
  devUsers: '/dev/users', // Development only: "Sign in as" picker

  // Requisitions (Nandakishore)
  requisitions: '/requisitions',
  requisitionStatus: (requisitionId: number) => `/requisitions/${requisitionId}/status`,
  requisitionRecruiter: (requisitionId: number) => `/requisitions/${requisitionId}/recruiter`,

  // Job Descriptions (Nandakishore)
  jobDescriptions: '/job-descriptions',
  jobDescription: (requisitionId: number) => `/requisitions/${requisitionId}/job-description`,
  jobDescriptionFile: (requisitionId: number) => `/requisitions/${requisitionId}/job-description/file`,
  jobDescriptionExtract: '/job-descriptions/extract',

  // Profiles (Nandakishore)
  profiles: (requisitionId: number) => `/requisitions/${requisitionId}/profiles`,
  profile: (requisitionId: number, candidateId: number) => `/requisitions/${requisitionId}/profiles/${candidateId}`,
  profileResume: (requisitionId: number, candidateId: number) => `/requisitions/${requisitionId}/profiles/${candidateId}/resume`,
  profilePan: (requisitionId: number, candidateId: number) => `/requisitions/${requisitionId}/profiles/${candidateId}/pan`,

  // Status tracker (screen: Nandakishore, API: Sameer)
  statusTracker: (requisitionId: number) => `/requisitions/${requisitionId}/status-tracker`,
  statusTrackerRow: (applicationId: number) => `/status-tracker/${applicationId}`,
  statusTrackerKeka: (applicationId: number) => `/status-tracker/${applicationId}/push-to-keka`,

  // ATS score (Nandakishore)
  atsScoresGenerate: '/ats-scores/generate',
  candidateSources: '/candidate-sources',

  // Interview Pipeline (Nandakishore)
  pipeline: '/pipeline',
  pipelineStages: '/pipeline-stages',
  pipelineStage: '/pipeline/stage',
  pipelineInterview: (applicationId: number, stageId: number) => `/pipeline/${applicationId}/interviews/${stageId}`,
  pipelineSubmitToClient: (applicationId: number) => `/pipeline/${applicationId}/submit-to-client`,

  // Interviews (Nandakishore)
  interviews: '/interviews',
  interview: (interviewId: number) => `/interviews/${interviewId}`,
  interviewSchedulable: '/interviews/schedulable',
  interviewBusy: '/interviews/busy',
  interviewCriteria: '/interviews/criteria',
  interviewReschedule: (interviewId: number) => `/interviews/${interviewId}/reschedule`,
  interviewCancel: (interviewId: number) => `/interviews/${interviewId}/cancel`,
  interviewHeld: (interviewId: number) => `/interviews/${interviewId}/held`,
  interviewScorecard: (interviewId: number, interviewerId: number) => `/interviews/${interviewId}/scorecards/${interviewerId}`,
  interviewPanel: '/interview-panel',

  // Candidates, KPIs, dashboard, reports (Nandakishore)
  candidates: '/candidates',
  candidate: (applicationId: number) => `/candidates/${applicationId}`,
  candidateTrack: (applicationId: number) => `/candidates/${applicationId}/track`,
  kekaPushed: (applicationId: number) => `/applications/${applicationId}/keka-pushed`,
  kpis: '/kpis',
  kpiTargets: '/kpis/targets',
  dashboard: '/dashboard',
  navCounts: '/nav-counts',
  resumeExtract: '/resume-extract',
  reports: '/reports',
  requisition: (requisitionId: number) => `/requisitions/${requisitionId}`,
  requisitionTimeline: (requisitionId: number) => `/requisitions/${requisitionId}/timeline`,

  // Recruiter Dashboard (Sameer, T24)
  recruiterDashboard: '/dashboard/recruiter',

  screeningCalling:'/SCreenCalling',
};
