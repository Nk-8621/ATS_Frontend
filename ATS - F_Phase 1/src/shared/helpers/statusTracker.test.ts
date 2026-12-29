import { describe, expect, it } from 'vitest';
import type { StatusTrackerRow } from '../models/common';
import { overallStatus, trackerCounts } from './statusTracker';

const row = (call: string, screen: string, stage: string | null): StatusTrackerRow => ({
  applicationId: 1, candidateId: 1, candidateName: 'A', mobile: '9000000000',
  callStatusId: 1, callStatus: call, screeningStatusId: 1, screeningStatus: screen,
  stageId: stage ? 1 : null, stageName: stage, kekaPushedOn: null,
});

describe('overallStatus', () => {
  it('follows the prototype rules', () => {
    expect(overallStatus(row('Not called', 'Pending', null))).toBe('To call');
    expect(overallStatus(row('Call back', 'Pending', null))).toBe('Calling: Call back');
    expect(overallStatus(row('Connected', 'Shortlisted', 'Shortlisted'))).toBe('Shortlisted');
    expect(overallStatus(row('Connected', 'Shortlisted', 'Round 2'))).toBe('Interview: Round 2');
    expect(overallStatus(row('Connected', 'Shortlisted', 'Offered'))).toBe('Offered');
    expect(overallStatus(row('Connected', 'Shortlisted', 'Joined'))).toBe('Onboarded');
    expect(overallStatus(row('Connected', 'Rejected', null))).toBe('Rejected');
    expect(overallStatus(row('Connected', 'Shortlisted', 'Rejected'))).toBe('Rejected');
  });
});

describe('trackerCounts', () => {
  it('counts each step reached', () => {
    const c = trackerCounts([
      row('Not called', 'Pending', null),
      row('Connected', 'Rejected', null),
      row('Connected', 'Shortlisted', 'Round 1'),
      row('Connected', 'Shortlisted', 'Joined'),
    ]);
    expect(c).toEqual({ screened: 3, called: 3, scheduled: 2, selected: 1, offered: 1, onboarded: 1 });
  });
  it('does not count the HR Round as selected, nor Selected as offered', () => {
    const c = trackerCounts([row('Connected', 'Shortlisted', 'HR Round'), row('Connected', 'Shortlisted', 'Selected')]);
    expect(c).toMatchObject({ scheduled: 2, selected: 1, offered: 0, onboarded: 0 });
  });
});
