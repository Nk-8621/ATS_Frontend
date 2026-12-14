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
      relevantExperienceYrs: null,
      primarySkills: null,
      secondarySkills: null,
      preferredLocation: null,
      alternateMobile: null,
      yearOfPassing: null,
    });
  });

  it('sends the extra fields cleaned', () => {
    const r = toProfileRequest({
      ...valid,
      relevantExperienceYrs: '2.25',
      primarySkills: ' SAP HCM, Payroll ',
      alternateMobile: '+91 91234 56780',
      yearOfPassing: '2018',
    });
    expect(r.relevantExperienceYrs).toBe(2.3);
    expect(r.primarySkills).toBe('SAP HCM, Payroll');
    expect(r.alternateMobile).toBe('9123456780');
    expect(r.yearOfPassing).toBe(2018);
  });
});

describe('validateProfile · extra fields', () => {
  it('relevant experience cannot be more than total', () => {
    expect(validateProfile({ ...valid, relevantExperienceYrs: '9' }).relevantExperienceYrs).toMatch(/more than total/);
    expect(validateProfile({ ...valid, relevantExperienceYrs: '2' }).relevantExperienceYrs).toBeUndefined();
  });
  it('alternate number must be valid and different', () => {
    expect(validateProfile({ ...valid, alternateMobile: '12345' }).alternateMobile).toBeDefined();
    expect(validateProfile({ ...valid, alternateMobile: valid.mobile }).alternateMobile).toMatch(/different/);
    expect(validateProfile({ ...valid, alternateMobile: '' }).alternateMobile).toBeUndefined();
  });
  it('year of passing is a sensible year', () => {
    expect(validateProfile({ ...valid, yearOfPassing: '1950' }).yearOfPassing).toBeDefined();
    expect(validateProfile({ ...valid, yearOfPassing: '2019' }).yearOfPassing).toBeUndefined();
  });
});
