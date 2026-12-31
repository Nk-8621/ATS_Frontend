import type { CandidateProfile } from '../models/common';

/**
 * Extra line after "added" when the candidate was already saved (same mobile or email): their saved profile was added
 * to this requisition and their saved details were kept. A chosen resume is this requisition's own (one resume per
 * requisition, 30 Dec): their other requisitions keep their resumes.
 */
export function existingProfileNote(saved: Pick<CandidateProfile, 'existingProfile' | 'otherRequisitions'>, resumeChosen: boolean): string {
  if (!saved.existingProfile) return '';
  const others = saved.otherRequisitions?.length ? ` (also on ${saved.otherRequisitions.join(', ')})` : '';
  return ` Already a saved candidate${others}: the saved details were kept${resumeChosen ? '; the resume is saved for this requisition only' : ''}. Edit the profile to update them.`;
}
