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
      lastWorkingDay: null,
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

describe('name rule (letters only)', () => {
  it.each(['Ravi Kumar', 'Anne-Marie', 'R. Kumar', 'Ána Lúcia', 'रवि कुमार'])('accepts %s', (fullName) => {
    expect(validateProfile({ ...valid, fullName }).fullName).toBeUndefined();
  });
  it.each(['Ravi@Kumar', 'Ravi123', '#Ravi', 'Ravi_Kumar', '<script>', '-Ravi', '..', 'R', 'Ravi!', 'Ravi/Kumar', "D'Souza"])('rejects %s', (fullName) => {
    expect(validateProfile({ ...valid, fullName }).fullName).toBeDefined();
  });
});

describe('fresher current CTC', () => {
  it('allows empty or 0 when experience is 0, and saves 0 as no CTC', () => {
    expect(validateProfile({ ...valid, experienceYrs: '0', ctcLpa: '' }).ctcLpa).toBeUndefined();
    expect(validateProfile({ ...valid, experienceYrs: '0', ctcLpa: '0' }).ctcLpa).toBeUndefined();
    expect(toProfileRequest({ ...valid, experienceYrs: '0', ctcLpa: '0' }).ctcLpa).toBeNull();
  });
  it('still needs a CTC above 0 when experience is more than 0', () => {
    expect(validateProfile({ ...valid, experienceYrs: '2', ctcLpa: '0' }).ctcLpa).toBeDefined();
    expect(validateProfile({ ...valid, experienceYrs: '2', ctcLpa: '' }).ctcLpa).toBeDefined();
  });
  it('rejects a negative or non-numeric CTC', () => {
    expect(validateProfile({ ...valid, experienceYrs: '0', ctcLpa: '-1' }).ctcLpa).toBeDefined();
    expect(validateProfile({ ...valid, ctcLpa: 'abc' }).ctcLpa).toBeDefined();
  });
});

describe('email and number formats', () => {
  it.each(['ravi@x..com', '.ravi@x.com', 'ravi.@x.com', 'ravi@x', 'ra vi@x.com', 'ravi@@x.com', 'ravi@x.c'])('rejects email %s', (email) => {
    expect(validateProfile({ ...valid, email }).email).toBeDefined();
  });
  it.each(['ravi.kumar@x.co.in', "o'neil@mail.com", 'ravi+jobs@gmail.com'])('accepts email %s', (email) => {
    expect(validateProfile({ ...valid, email }).email).toBeUndefined();
  });
  it.each(['1e1', '0x10', '5 yrs', '5.'])('rejects experience %s', (experienceYrs) => {
    expect(validateProfile({ ...valid, experienceYrs }).experienceYrs).toBeDefined();
  });
});

describe('profile text rules', () => {
  it('refuses symbol-only text and bad locations', () => {
    const errors = validateProfile({ ...valid, location: '@@@', qualification: '###', currentCompany: '<script>', preferredLocation: 'Pune/Remote', noticePeriod: '---', primarySkills: '123' });
    for (const f of ['location', 'qualification', 'currentCompany', 'preferredLocation', 'noticePeriod', 'primarySkills'] as const) expect(errors[f]).toBeDefined();
  });
  it('accepts normal values', () => {
    expect(validateProfile({ ...valid, location: 'Hyderabad, Telangana', qualification: 'B.Tech', currentCompany: 'Acme Pvt. Ltd.', noticePeriod: '30', primarySkills: 'C#, .NET' })).toEqual({});
  });
});

describe('last working day (HR, 23 Dec)', () => {
  const iso = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  it('is required with "In notice period", from today up to 6 months ahead', () => {
    expect(validateProfile({ ...valid, noticePeriod: 'In notice period' }).lastWorkingDay).toMatch(/Enter the last working day/);
    expect(validateProfile({ ...valid, noticePeriod: 'In notice period', lastWorkingDay: iso(-1) }).lastWorkingDay).toMatch(/passed/);
    expect(validateProfile({ ...valid, noticePeriod: 'In notice period', lastWorkingDay: iso(200) }).lastWorkingDay).toMatch(/6 months/);
    expect(validateProfile({ ...valid, noticePeriod: 'In notice period', lastWorkingDay: iso(20) }).lastWorkingDay).toBeUndefined();
  });
  it('is sent only with "In notice period"', () => {
    expect(toProfileRequest({ ...valid, noticePeriod: 'In notice period', lastWorkingDay: iso(20) }).lastWorkingDay).toBe(iso(20));
    expect(toProfileRequest({ ...valid, noticePeriod: '30 days', lastWorkingDay: iso(20) }).lastWorkingDay).toBeNull();
  });
});
