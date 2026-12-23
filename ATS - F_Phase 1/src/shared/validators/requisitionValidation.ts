import { textProblem } from './textRules';

/** Same limits as the API (RequisitionLimits) and the database. */
export const REQ_LIMITS = { title: 150, location: 100, openingsMin: 1, openingsMax: 999 } as const;

export interface NewRequisitionForm {
  title: string;
  location: string;
  openings: string; // raw input text
  recruiterUserId: string; // '' when not chosen
}

export type NewRequisitionErrors = Partial<Record<keyof NewRequisitionForm, string>>;

export function validateNewRequisition(form: NewRequisitionForm, requireRecruiter: boolean): NewRequisitionErrors {
  const errors: NewRequisitionErrors = {};
  const title = form.title.trim();
  const location = form.location.trim();

  const titleProblem = textProblem(title, 'text');
  if (!title) errors.title = 'Enter the role name.';
  else if (title.length > REQ_LIMITS.title) errors.title = `Keep the role name under ${REQ_LIMITS.title} characters.`;
  else if (titleProblem) errors.title = titleProblem;

  const locationProblem = textProblem(location, 'location');
  if (!location) errors.location = 'Enter the location.';
  else if (location.length > REQ_LIMITS.location) errors.location = `Keep the location under ${REQ_LIMITS.location} characters.`;
  else if (locationProblem) errors.location = locationProblem;

  const openings = Number(form.openings);
  if (form.openings.trim() === '') errors.openings = 'Enter the number of openings.';
  else if (!/^\d+$/.test(form.openings.trim()) || !Number.isInteger(openings) || openings < REQ_LIMITS.openingsMin || openings > REQ_LIMITS.openingsMax) {
    errors.openings = `Openings must be a whole number from ${REQ_LIMITS.openingsMin} to ${REQ_LIMITS.openingsMax}.`;
  }

  if (requireRecruiter && !form.recruiterUserId) errors.recruiterUserId = 'Choose the recruiter.';

  return errors;
}
