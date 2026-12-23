import { describe, expect, it } from 'vitest';
import { TEXT_RULE_MESSAGES as M, textProblem } from './textRules';

describe('textProblem', () => {
  it('leaves empty values to the required checks', () => {
    expect(textProblem('   ', 'text')).toBeNull();
  });
  it('accepts normal text and refuses symbol-only or number-only text', () => {
    for (const ok of ['.NET Developer', 'C#', 'B.Tech / MBA (HR)', 'SAP HCM 2']) expect(textProblem(ok, 'text')).toBeNull();
    for (const bad of ['@@@###', '12345', '###', '...']) expect(textProblem(bad, 'text')).toBe(M.text);
  });
  it('refuses < and > in every kind', () => {
    for (const kind of ['text', 'location', 'experience', 'budget', 'notice'] as const) {
      expect(textProblem('<script>alert(1)</script>', kind)).toBe(M.angle);
    }
  });
  it('allows letters, spaces, commas, dots and hyphens in a location', () => {
    for (const ok of ['Hyderabad', 'Hyderabad, Telangana', 'St. Louis', 'Navi-Mumbai', 'Bengaluru, Remote']) expect(textProblem(ok, 'location')).toBeNull();
    for (const bad of ['@@@', 'Hyderabad 500081', 'Pune/Remote', 'Chennai (Hybrid)', ', .-']) expect(textProblem(bad, 'location')).toBe(M.location);
  });
  it('needs a number in experience and budget', () => {
    expect(textProblem('3-5 years', 'experience')).toBeNull();
    expect(textProblem('Senior', 'experience')).toBe(M.experience);
    expect(textProblem('10-14 LPA', 'budget')).toBeNull();
    expect(textProblem('Negotiable', 'budget')).toBe(M.budget);
  });
  it('accepts a notice period with a letter or a number', () => {
    for (const ok of ['30 days', 'Immediate', '60']) expect(textProblem(ok, 'notice')).toBeNull();
    expect(textProblem('---', 'notice')).toBe(M.notice);
  });
});
