import { describe, expect, it } from 'vitest';
import {
  JD_FILE_EXTENSIONS,
  MAX_FILE_BYTES,
  toNullable,
  validateFile,
  validateJobDescription,
  type JdFormValues,
} from './validation';

const base: JdFormValues = {
  hireType: 'Internal',
  clientName: '',
  experienceRequired: '',
  qualification: '',
  budgetRange: '',
  noticePeriod: '',
  keySkills: 'SQL',
  responsibilities: '',
};

describe('validateJobDescription', () => {
  it('accepts key skills without responsibilities', () => {
    expect(validateJobDescription(base)).toEqual({});
  });

  it('accepts responsibilities without key skills', () => {
    expect(validateJobDescription({ ...base, keySkills: '', responsibilities: 'Build reports' })).toEqual({});
  });

  it('requires key skills or responsibilities', () => {
    const errors = validateJobDescription({ ...base, keySkills: '  ', responsibilities: '' });
    expect(errors.keySkills).toBeDefined();
    expect(errors.responsibilities).toBeDefined();
  });

  it('requires client name for a client hire', () => {
    expect(validateJobDescription({ ...base, hireType: 'Client' }).clientName).toBeDefined();
    expect(validateJobDescription({ ...base, hireType: 'Client', clientName: 'Acme' })).toEqual({});
  });

  it('does not require client name for an internal hire', () => {
    expect(validateJobDescription({ ...base, hireType: 'Internal' }).clientName).toBeUndefined();
  });

  it('enforces maximum lengths', () => {
    expect(validateJobDescription({ ...base, budgetRange: '9'.repeat(51) }).budgetRange).toBeDefined();
    expect(validateJobDescription({ ...base, budgetRange: '9'.repeat(50) }).budgetRange).toBeUndefined();
  });

  it('applies the text rules to JD fields', () => {
    const errors = validateJobDescription({
      ...base, hireType: 'Client', clientName: '@@@', qualification: '###', experienceRequired: 'Senior',
      budgetRange: 'Negotiable', noticePeriod: '---', keySkills: '<b>C#</b>',
    });
    expect(Object.keys(errors).sort()).toEqual(['budgetRange', 'clientName', 'experienceRequired', 'keySkills', 'noticePeriod', 'qualification']);
    expect(validateJobDescription({ ...base, hireType: 'Client', clientName: 'Acme Corp', qualification: 'B.Tech / MBA (HR)',
      experienceRequired: '3-5 years', budgetRange: '10-14 LPA', noticePeriod: 'Immediate' })).toEqual({});
  });
});

describe('validateFile', () => {
  it('accepts allowed types within the limit', () => {
    expect(validateFile({ name: 'JD.PDF', size: 1000 }, JD_FILE_EXTENSIONS)).toBeNull();
    expect(validateFile({ name: 'jd.docx', size: MAX_FILE_BYTES }, JD_FILE_EXTENSIONS)).toBeNull();
  });

  it('rejects other types', () => {
    expect(validateFile({ name: 'jd.exe', size: 10 }, JD_FILE_EXTENSIONS)).toMatch(/Only/);
    expect(validateFile({ name: 'jd', size: 10 }, JD_FILE_EXTENSIONS)).toMatch(/Only/);
  });

  it('rejects files over 500 KB and empty files', () => {
    expect(validateFile({ name: 'jd.pdf', size: MAX_FILE_BYTES + 1 }, JD_FILE_EXTENSIONS)).toMatch(/limit/);
    expect(validateFile({ name: 'jd.pdf', size: 0 }, JD_FILE_EXTENSIONS)).toMatch(/empty/);
  });
});

describe('toNullable', () => {
  it('trims and nulls empty text', () => {
    expect(toNullable('  ')).toBeNull();
    expect(toNullable(' a ')).toBe('a');
  });
});
