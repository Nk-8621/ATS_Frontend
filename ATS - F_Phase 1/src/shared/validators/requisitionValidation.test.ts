import { describe, expect, it } from 'vitest';
import { validateNewRequisition, type NewRequisitionForm } from './requisitionValidation';

const ok: NewRequisitionForm = { title: 'SAP ABAP Developer', location: 'Hyderabad', openings: '2', recruiterUserId: '' };

describe('validateNewRequisition', () => {
  it('accepts a valid recruiter entry', () => {
    expect(validateNewRequisition(ok, false)).toEqual({});
  });

  it('requires title, location and openings', () => {
    const e = validateNewRequisition({ title: ' ', location: '', openings: '', recruiterUserId: '' }, false);
    expect(Object.keys(e).sort()).toEqual(['location', 'openings', 'title']);
  });

  it('rejects openings outside 1-999 or not whole', () => {
    expect(validateNewRequisition({ ...ok, openings: '0' }, false).openings).toBeDefined();
    expect(validateNewRequisition({ ...ok, openings: '1000' }, false).openings).toBeDefined();
    expect(validateNewRequisition({ ...ok, openings: '1.5' }, false).openings).toBeDefined();
    expect(validateNewRequisition({ ...ok, openings: '999' }, false).openings).toBeUndefined();
  });

  it('enforces title and location length', () => {
    expect(validateNewRequisition({ ...ok, title: 'x'.repeat(151) }, false).title).toBeDefined();
    expect(validateNewRequisition({ ...ok, location: 'x'.repeat(101) }, false).location).toBeDefined();
  });

  it('requires a recruiter only for the HR Manager', () => {
    expect(validateNewRequisition(ok, true).recruiterUserId).toBeDefined();
    expect(validateNewRequisition({ ...ok, recruiterUserId: '3' }, true)).toEqual({});
  });
});
