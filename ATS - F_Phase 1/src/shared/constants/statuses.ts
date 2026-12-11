/* Call and screening statuses: ids match dbo.CallStatuses and dbo.ScreeningStatuses. */

export const CALL_STATUSES = [
  { id: 1, name: 'Not called' },
  { id: 2, name: 'Connected' },
  { id: 3, name: 'Not reachable' },
  { id: 4, name: 'Call back' },
  { id: 5, name: 'Interested' },
  { id: 6, name: 'Not interested' },
] as const;

export const SCREENING_STATUSES = [
  { id: 1, name: 'Pending' },
  { id: 2, name: 'Shortlisted' },
  { id: 3, name: 'Rejected' },
] as const;
