import { describe, expect, it } from 'vitest';
import { emptyProfileForm, normalizeMobile, toProfileRequest, validateProfile, type ProfileFormValues } from './profileValidation';

const valid: ProfileFormValues = {
  ...emptyProfileForm,
  fullName: 'Ravi Kumar',
  mobile: '98480 12345',
  email: 'Ravi@Mail.com',
  experienceYrs: '5',
  ctcLpa: '12',
};

describe('normalizeMobile', () => {
  it('accepts common formats', () => {
    expect(normalizeMobile('+91 98480 12345')).toBe('9848012345');
    expect(normalizeMobile('098480-12345')).toBe('9848012345');
    expect(normalizeMobile('9848012345')).toBe('9848012345');
  });

  it('rejects numbers that are not Indian mobiles', () => {
    expect(normalizeMobile('1234567890')).toBeNull();
    expect(normalizeMobile('98480')).toBeNull();
  });
});

describe('validateProfile', () => {
  it('accepts a complete profile', () => {
    expect(validateProfile(valid)).toEqual({});
  });

  it('requires name, mobile, email and experience', () => {
    const errors = validateProfile(emptyProfileForm);
    expect(Object.keys(errors).sort()).toEqual(['email', 'experienceYrs', 'fullName', 'mobile']);
  });

  it('requires CTC when experience is more than 0', () => {
    expect(validateProfile({ ...valid, ctcLpa: '' }).ctcLpa).toBeDefined();
  });

  it('does not require CTC for a fresher', () => {
    expect(validateProfile({ ...valid, experienceYrs: '0', ctcLpa: '' })).toEqual({});
  });

  it('rejects bad mobile, email and out-of-range numbers', () => {
    const errors = validateProfile({ ...valid, mobile: '12345', email: 'ravi', experienceYrs: '61', ctcLpa: '-1' });
    expect(Object.keys(errors).sort()).toEqual(['ctcLpa', 'email', 'experienceYrs', 'mobile']);
  });
});

describe('toProfileRequest', () => {
  it('cleans values for the API', () => {
    expect(toProfileRequest({ ...valid, location: '  ', experienceYrs: '4.25' })).toEqual({
      fullName: 'Ravi Kumar',
      mobile: '9848012345',
      email: 'ravi@mail.com',
      experienceYrs: 4.3,
      location: null,
      qualification: null,
      ctcLpa: 12,
      sourceId: 1,
      currentCompany: null,
      expectedCtcLpa: null,
      noticePeriod: null,
    });
  });
});
