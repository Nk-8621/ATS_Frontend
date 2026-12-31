import { describe, expect, it } from 'vitest';
import { existingProfileNote } from './profileNotice';

describe('existingProfileNote', () => {
  it('says nothing for a new candidate', () => {
    expect(existingProfileNote({ existingProfile: false }, true)).toBe('');
  });
  it('explains an existing profile added to another requisition', () => {
    const text = existingProfileNote({ existingProfile: true, otherRequisitions: ['REQ-145'] }, true);
    expect(text).toContain('also on REQ-145');
    expect(text).toContain('resume is saved for this requisition only');
  });
});
