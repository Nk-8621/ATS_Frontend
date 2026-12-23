import type { CandidateProfile, SaveProfileRequest } from '../models/common';

/** Same limits as the API (ProfileLimits) and the Candidates table. */
import { type TextKind, textProblem } from './textRules';
import { IN_NOTICE, LAST_WORKING_DAY_MAX_DAYS } from '../helpers/notice';
import { todayIso } from '../helpers/dates';

export const PROFILE_LIMITS = {
  fullName: 100,
  email: 254,
  location: 100,
  qualification: 100,
  experienceMax: 60,
  ctcMax: 9999.99,
  currentCompany: 150,
  noticePeriod: 30,
  skills: 300,
  yearOfPassingMin: 1970,
} as const;

export const RESUME_EXTENSIONS = ['.pdf', '.doc', '.docx'] as const;
export const PAN_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;

/** Form values as typed (strings), before conversion for the API. */
export interface ProfileFormValues {
  fullName: string;
  mobile: string;
  email: string;
  experienceYrs: string;
  location: string;
  qualification: string;
  ctcLpa: string;
  sourceId: string;
  currentCompany: string;
  expectedCtcLpa: string;
  noticePeriod: string;
  /** Only with "In notice period": "2027-01-15". */
  lastWorkingDay: string;
  relevantExperienceYrs: string;
  primarySkills: string;
  secondarySkills: string;
  preferredLocation: string;
  alternateMobile: string;
  yearOfPassing: string;
}

export type ProfileFormErrors = Partial<Record<keyof ProfileFormValues | 'resume' | 'pan', string>>;

export const emptyProfileForm: ProfileFormValues = {
  fullName: '',
  mobile: '',
  email: '',
  experienceYrs: '',
  location: '',
  qualification: '',
  ctcLpa: '',
  sourceId: '1',
  currentCompany: '',
  expectedCtcLpa: '',
  noticePeriod: '',
  lastWorkingDay: '',
  relevantExperienceYrs: '',
  primarySkills: '',
  secondarySkills: '',
  preferredLocation: '',
  alternateMobile: '',
  yearOfPassing: '',
};

/** "+91 98480 12345", "098480-12345" and "9848012345" all become "9848012345". Returns null if not valid. */
export function normalizeMobile(value: string): string | null {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** name@domain.tld: no spaces, no double dots, no dot at the start or just before @. Same rule as the API. */
const EMAIL = /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** Person names: letters (any language), spaces, dots and hyphens only; must start with a letter. Same rule as the API. */
export const PERSON_NAME = /^\p{L}[\p{L}\p{M} .-]*$/u;
export const NAME_RULE_MESSAGE = 'Use letters only (spaces, dots and hyphens are allowed).';

function toNumber(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  // Plain numbers only ("5", "4.5"); "1e1", "0x10" and "5 yrs" are not accepted.
  if (!/^-?\d+(\.\d+)?$/.test(v)) return NaN;
  return Number(v);
}

/** Profile rules (same as the API): name, mobile, email, experience required; CTC required when experience > 0. */
export function validateProfile(values: ProfileFormValues): ProfileFormErrors {
  const errors: ProfileFormErrors = {};

  const name = values.fullName.trim();
  if (!name) errors.fullName = "Enter the candidate's name.";
  else if (name.length > PROFILE_LIMITS.fullName) errors.fullName = `Keep the name under ${PROFILE_LIMITS.fullName} characters.`;
  else if (!PERSON_NAME.test(name)) errors.fullName = NAME_RULE_MESSAGE;
  else if (name.replace(/[^\p{L}]/gu, '').length < 2) errors.fullName = 'Enter at least 2 letters.';

  if (!values.mobile.trim()) errors.mobile = 'Enter the mobile number.';
  else if (!normalizeMobile(values.mobile)) errors.mobile = 'Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.';

  const email = values.email.trim();
  if (!email) errors.email = 'Enter the email address.';
  else if (email.length > PROFILE_LIMITS.email || !EMAIL.test(email)) errors.email = 'Enter a valid email address.';

  const exp = toNumber(values.experienceYrs);
  if (exp === null) errors.experienceYrs = 'Enter the experience in years (0 for a fresher).';
  else if (Number.isNaN(exp) || exp < 0 || exp > PROFILE_LIMITS.experienceMax)
    errors.experienceYrs = `Experience must be between 0 and ${PROFILE_LIMITS.experienceMax} years.`;

  // Freshers (experience 0) may leave the current CTC empty or enter 0; 0 is saved as "no CTC".
  const ctc = toNumber(values.ctcLpa);
  const fresher = exp === 0;
  if (ctc === null || (ctc === 0 && fresher)) {
    if (exp !== null && !Number.isNaN(exp) && exp > 0) errors.ctcLpa = 'Enter the current CTC (required when experience is more than 0).';
  } else if (Number.isNaN(ctc) || ctc < 0 || ctc > PROFILE_LIMITS.ctcMax) {
    errors.ctcLpa = `CTC must be between 0 and ${PROFILE_LIMITS.ctcMax} LPA.`;
  } else if (ctc === 0) {
    errors.ctcLpa = 'Current CTC must be more than 0 when experience is more than 0.';
  }

  const ectc = toNumber(values.expectedCtcLpa);
  if (ectc !== null && (Number.isNaN(ectc) || ectc <= 0 || ectc > PROFILE_LIMITS.ctcMax))
    errors.expectedCtcLpa = `Expected CTC must be more than 0 and up to ${PROFILE_LIMITS.ctcMax} LPA.`;
  if (values.currentCompany.trim().length > PROFILE_LIMITS.currentCompany)
    errors.currentCompany = `Keep the company under ${PROFILE_LIMITS.currentCompany} characters.`;
  if (values.noticePeriod.trim().length > PROFILE_LIMITS.noticePeriod)
    errors.noticePeriod = `Keep the notice period under ${PROFILE_LIMITS.noticePeriod} characters.`;
  // In notice period (HR, 23 Dec): the last working day, from today up to 6 months ahead.
  if (values.noticePeriod === IN_NOTICE) {
    const lwd = values.lastWorkingDay.trim();
    if (!lwd) errors.lastWorkingDay = 'Enter the last working day.';
    else if (lwd < todayIso()) errors.lastWorkingDay = 'The last working day has passed. Choose Immediate as the notice period, or a new date.';
    else if (lwd > todayIso(LAST_WORKING_DAY_MAX_DAYS)) errors.lastWorkingDay = 'Keep the last working day within 6 months from today.';
  }

  const rel = toNumber(values.relevantExperienceYrs);
  if (rel !== null) {
    if (Number.isNaN(rel) || rel < 0 || rel > PROFILE_LIMITS.experienceMax)
      errors.relevantExperienceYrs = `Relevant experience must be between 0 and ${PROFILE_LIMITS.experienceMax} years.`;
    else if (exp !== null && !Number.isNaN(exp) && rel > exp) errors.relevantExperienceYrs = 'Relevant experience cannot be more than total experience.';
  }
  if (values.primarySkills.trim().length > PROFILE_LIMITS.skills) errors.primarySkills = `Keep the primary skills under ${PROFILE_LIMITS.skills} characters.`;
  if (values.secondarySkills.trim().length > PROFILE_LIMITS.skills) errors.secondarySkills = `Keep the secondary skills under ${PROFILE_LIMITS.skills} characters.`;
  if (values.preferredLocation.trim().length > PROFILE_LIMITS.location)
    errors.preferredLocation = `Keep the preferred location under ${PROFILE_LIMITS.location} characters.`;
  if (values.alternateMobile.trim()) {
    const alt = normalizeMobile(values.alternateMobile);
    if (!alt) errors.alternateMobile = 'Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.';
    else if (alt === normalizeMobile(values.mobile)) errors.alternateMobile = 'The alternate number must be different from the mobile number.';
  }
  const maxYear = new Date().getFullYear() + 1;
  const yop = toNumber(values.yearOfPassing);
  if (yop !== null && (Number.isNaN(yop) || !Number.isInteger(yop) || yop < PROFILE_LIMITS.yearOfPassingMin || yop > maxYear))
    errors.yearOfPassing = `Enter a year between ${PROFILE_LIMITS.yearOfPassingMin} and ${maxYear}.`;

  if (values.location.trim().length > PROFILE_LIMITS.location) errors.location = `Keep the location under ${PROFILE_LIMITS.location} characters.`;
  if (values.qualification.trim().length > PROFILE_LIMITS.qualification)
    errors.qualification = `Keep the qualification under ${PROFILE_LIMITS.qualification} characters.`;

  applyTextRules(values, errors);
  return errors;
}

/** Which content rule each optional profile text field follows. */
const PROFILE_TEXT_KINDS: Partial<Record<keyof ProfileFormValues, TextKind>> = {
  location: 'location',
  preferredLocation: 'location',
  qualification: 'text',
  currentCompany: 'text',
  noticePeriod: 'notice',
  primarySkills: 'text',
  secondarySkills: 'text',
};

/** Adds content-rule errors to fields that have no other error yet. */
function applyTextRules(values: ProfileFormValues, errors: ProfileFormErrors): void {
  (Object.keys(PROFILE_TEXT_KINDS) as (keyof ProfileFormValues)[]).forEach((field) => {
    if (errors[field]) return;
    const problem = textProblem(String(values[field] ?? ''), PROFILE_TEXT_KINDS[field]!);
    if (problem) errors[field] = problem;
  });
}

/** Converts valid form values to the API body. Call validateProfile first. */
export function toProfileRequest(values: ProfileFormValues): SaveProfileRequest {
  const text = (v: string) => (v.trim() ? v.trim() : null);
  return {
    fullName: values.fullName.trim(),
    mobile: normalizeMobile(values.mobile) ?? values.mobile.trim(),
    email: values.email.trim().toLowerCase(),
    experienceYrs: Math.round(Number(values.experienceYrs) * 10) / 10,
    location: text(values.location),
    qualification: text(values.qualification),
    ctcLpa: values.ctcLpa.trim() && Number(values.ctcLpa) !== 0 ? Math.round(Number(values.ctcLpa) * 100) / 100 : null,
    sourceId: Number(values.sourceId) || 1,
    currentCompany: text(values.currentCompany),
    expectedCtcLpa: values.expectedCtcLpa.trim() ? Math.round(Number(values.expectedCtcLpa) * 100) / 100 : null,
    noticePeriod: text(values.noticePeriod),
    lastWorkingDay: values.noticePeriod === IN_NOTICE && values.lastWorkingDay.trim() ? values.lastWorkingDay.trim() : null,
    relevantExperienceYrs: values.relevantExperienceYrs.trim() ? Math.round(Number(values.relevantExperienceYrs) * 10) / 10 : null,
    primarySkills: text(values.primarySkills),
    secondarySkills: text(values.secondarySkills),
    preferredLocation: text(values.preferredLocation),
    alternateMobile: values.alternateMobile.trim() ? (normalizeMobile(values.alternateMobile) ?? values.alternateMobile.trim()) : null,
    yearOfPassing: values.yearOfPassing.trim() ? Number(values.yearOfPassing) : null,
  };
}

/** Fills the form from a saved profile (for editing). */
export function toProfileForm(p: CandidateProfile): ProfileFormValues {
  return {
    fullName: p.fullName,
    mobile: p.mobile,
    email: p.email,
    experienceYrs: String(p.experienceYrs),
    location: p.location ?? '',
    qualification: p.qualification ?? '',
    ctcLpa: p.ctcLpa === null ? '' : String(p.ctcLpa),
    sourceId: String(p.sourceId),
    currentCompany: p.currentCompany ?? '',
    expectedCtcLpa: p.expectedCtcLpa == null ? '' : String(p.expectedCtcLpa),
    noticePeriod: p.noticePeriod ?? '',
    lastWorkingDay: p.lastWorkingDay ?? '',
    relevantExperienceYrs: p.relevantExperienceYrs == null ? '' : String(p.relevantExperienceYrs),
    primarySkills: p.primarySkills ?? '',
    secondarySkills: p.secondarySkills ?? '',
    preferredLocation: p.preferredLocation ?? '',
    alternateMobile: p.alternateMobile ?? '',
    yearOfPassing: p.yearOfPassing == null ? '' : String(p.yearOfPassing),
  };
}
