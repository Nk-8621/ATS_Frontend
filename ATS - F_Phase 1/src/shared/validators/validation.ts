import type { HireType } from '../models/common';
import { type TextKind, textProblem } from './textRules';

/** 500 KB limit agreed on 3 Dec. */
export const MAX_FILE_BYTES = 500 * 1024;
export const JD_FILE_EXTENSIONS = ['.pdf', '.doc', '.docx'] as const;

export const JD_LIMITS = {
  clientName: 150,
  experienceRequired: 50,
  qualification: 150,
  budgetRange: 50,
  noticePeriod: 50,
  keySkills: 1000,
  responsibilities: 4000,
} as const;

/** Which content rule each JD text field follows. */
const JD_TEXT_KINDS: Record<keyof typeof JD_LIMITS, TextKind> = {
  clientName: 'text',
  experienceRequired: 'experience',
  qualification: 'text',
  budgetRange: 'budget',
  noticePeriod: 'notice',
  keySkills: 'text',
  responsibilities: 'text',
};

export interface JdFormValues {
  hireType: HireType;
  clientName: string;
  experienceRequired: string;
  qualification: string;
  budgetRange: string;
  noticePeriod: string;
  keySkills: string;
  responsibilities: string;
}

export type JdFormErrors = Partial<Record<keyof JdFormValues | 'file', string>>;

/** Returns an error message, or null when the file is acceptable. */
export function validateFile(
  file: { name: string; size: number },
  allowedExtensions: readonly string[],
  maxBytes = MAX_FILE_BYTES,
): string | null {
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!allowedExtensions.includes(ext)) {
    return `Only ${allowedExtensions.join(', ')} files are allowed.`;
  }
  if (file.size === 0) return 'The file is empty.';
  if (file.size > maxBytes) {
    return `The file is ${Math.ceil(file.size / 1024)} KB. The limit is ${Math.round(maxBytes / 1024)} KB.`;
  }
  return null;
}

/** Job Description rules from the Phase 1 screen analysis (S7). */
export function validateJobDescription(values: JdFormValues): JdFormErrors {
  const errors: JdFormErrors = {};
  const has = (v: string) => v.trim().length > 0;

  if (values.hireType === 'Client' && !has(values.clientName)) {
    errors.clientName = 'Enter the client name for a client hire.';
  }
  if (!has(values.keySkills) && !has(values.responsibilities)) {
    const msg = 'Add key skills or responsibilities.';
    errors.keySkills = msg;
    errors.responsibilities = msg;
  }

  (Object.keys(JD_LIMITS) as (keyof typeof JD_LIMITS)[]).forEach((field) => {
    const value = values[field];
    if (errors[field]) return;
    if (value.trim().length > JD_LIMITS[field]) {
      errors[field] = `Keep this under ${JD_LIMITS[field]} characters.`;
      return;
    }
    const problem = textProblem(value, JD_TEXT_KINDS[field]);
    if (problem) errors[field] = problem;
  });

  return errors;
}

/** Trims text and turns empty strings into null for the API. */
export function toNullable(value: string): string | null {
  const v = value.trim();
  return v.length ? v : null;
}
