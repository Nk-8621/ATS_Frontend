import type { CandidateProfile } from '../models/common';

/**
 * Extra line after "added" when the candidate was already saved (same mobile or email): their saved profile was added
 * to this requisition, their saved details were kept, and a chosen resume replaced the earlier one.
 */
export function existingProfileNote(saved: Pick<CandidateProfile, 'existingProfile' | 'otherRequisitions'>, resumeChosen: boolean): string {
  if (!saved.existingProfile) return '';
  const others = saved.otherRequisitions?.length ? ` (also on ${saved.otherRequisitions.join(', ')})` : '';
  return ` Already a saved candidate${others}: the saved details were kept${resumeChosen ? ' and the new resume replaced the earlier one' : ''}. Edit the profile to update them.`;
}
