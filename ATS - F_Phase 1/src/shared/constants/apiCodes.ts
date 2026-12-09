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

  // Recruiter Dashboard (Sameer, T24)
  recruiterDashboard: '/dashboard/recruiter',

  screeningCalling:'/SCreenCalling',
};
