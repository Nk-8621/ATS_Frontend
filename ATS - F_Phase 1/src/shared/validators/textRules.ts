/** Content rules for free-text fields (agreed 22 Dec). Same rules as the API (TextRules.cs). */
export type TextKind = 'text' | 'location' | 'experience' | 'budget' | 'notice';

export const TEXT_RULE_MESSAGES = {
  angle: 'The characters < and > are not allowed.',
  text: 'Use words, not only numbers or symbols.',
  location: 'Use letters only (spaces, commas, dots and hyphens are allowed).',
  experience: 'Include a number, for example 3-5 years.',
  budget: 'Include a number, for example 10-14 LPA.',
  notice: 'Enter the notice period, for example 30 days or Immediate.',
} as const;

const LETTER = /\p{L}/u;
const DIGIT = /\d/;
const ANGLE = /[<>]/;
const LOCATION = /^[\p{L}\p{M} ,.-]+$/u;

/** Returns the error message for the value, or null when it is fine. Empty values are left to the required checks. */
export function textProblem(value: string, kind: TextKind): string | null {
  const v = value.trim();
  if (!v) return null;
  if (ANGLE.test(v)) return TEXT_RULE_MESSAGES.angle;
  const hasLetter = LETTER.test(v);
  const hasDigit = DIGIT.test(v);
  switch (kind) {
    case 'location':
      return hasLetter && LOCATION.test(v) ? null : TEXT_RULE_MESSAGES.location;
    case 'experience':
      return hasDigit ? null : TEXT_RULE_MESSAGES.experience;
    case 'budget':
      return hasDigit ? null : TEXT_RULE_MESSAGES.budget;
    case 'notice':
      return hasLetter || hasDigit ? null : TEXT_RULE_MESSAGES.notice;
    default:
      return hasLetter ? null : TEXT_RULE_MESSAGES.text;
  }
}
