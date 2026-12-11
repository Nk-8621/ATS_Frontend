import type { CandidateProfile, SaveProfileRequest } from '../models/common';

/** Same limits as the API (ProfileLimits) and the Candidates table. */
export const PROFILE_LIMITS = {
  fullName: 100,
  email: 254,
  location: 100,
  qualification: 100,
  experienceMax: 60,
  ctcMax: 9999.99,
  currentCompany: 150,
  noticePeriod: 30,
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
};

/** "+91 98480 12345", "098480-12345" and "9848012345" all become "9848012345". Returns null if not valid. */
export function normalizeMobile(value: string): string | null {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function toNumber(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** Profile rules (same as the API): name, mobile, email, experience required; CTC required when experience > 0. */
export function validateProfile(values: ProfileFormValues): ProfileFormErrors {
  const errors: ProfileFormErrors = {};

  const name = values.fullName.trim();
  if (!name) errors.fullName = "Enter the candidate's name.";
  else if (name.length > PROFILE_LIMITS.fullName) errors.fullName = `Keep the name under ${PROFILE_LIMITS.fullName} characters.`;

  if (!values.mobile.trim()) errors.mobile = 'Enter the mobile number.';
  else if (!normalizeMobile(values.mobile)) errors.mobile = 'Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.';

  const email = values.email.trim();
  if (!email) errors.email = 'Enter the email address.';
  else if (email.length > PROFILE_LIMITS.email || !EMAIL.test(email)) errors.email = 'Enter a valid email address.';

  const exp = toNumber(values.experienceYrs);
  if (exp === null) errors.experienceYrs = 'Enter the experience in years (0 for a fresher).';
  else if (Number.isNaN(exp) || exp < 0 || exp > PROFILE_LIMITS.experienceMax)
    errors.experienceYrs = `Experience must be between 0 and ${PROFILE_LIMITS.experienceMax} years.`;

  const ctc = toNumber(values.ctcLpa);
  if (ctc === null) {
    if (exp !== null && !Number.isNaN(exp) && exp > 0) errors.ctcLpa = 'Enter the current CTC (required when experience is more than 0).';
  } else if (Number.isNaN(ctc) || ctc <= 0 || ctc > PROFILE_LIMITS.ctcMax) {
    errors.ctcLpa = `CTC must be more than 0 and up to ${PROFILE_LIMITS.ctcMax} LPA.`;
  }

  const ectc = toNumber(values.expectedCtcLpa);
  if (ectc !== null && (Number.isNaN(ectc) || ectc <= 0 || ectc > PROFILE_LIMITS.ctcMax))
    errors.expectedCtcLpa = `Expected CTC must be more than 0 and up to ${PROFILE_LIMITS.ctcMax} LPA.`;
  if (values.currentCompany.trim().length > PROFILE_LIMITS.currentCompany)
    errors.currentCompany = `Keep the company under ${PROFILE_LIMITS.currentCompany} characters.`;
  if (values.noticePeriod.trim().length > PROFILE_LIMITS.noticePeriod)
    errors.noticePeriod = `Keep the notice period under ${PROFILE_LIMITS.noticePeriod} characters.`;

  if (values.location.trim().length > PROFILE_LIMITS.location) errors.location = `Keep the location under ${PROFILE_LIMITS.location} characters.`;
  if (values.qualification.trim().length > PROFILE_LIMITS.qualification)
    errors.qualification = `Keep the qualification under ${PROFILE_LIMITS.qualification} characters.`;

  return errors;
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
    ctcLpa: values.ctcLpa.trim() ? Math.round(Number(values.ctcLpa) * 100) / 100 : null,
    sourceId: Number(values.sourceId) || 1,
    currentCompany: text(values.currentCompany),
    expectedCtcLpa: values.expectedCtcLpa.trim() ? Math.round(Number(values.expectedCtcLpa) * 100) / 100 : null,
    noticePeriod: text(values.noticePeriod),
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
  };
}
