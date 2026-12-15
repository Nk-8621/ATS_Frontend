import { describe, expect, it } from 'vitest';
import { isBackwardStage, isPairSwitch, MOVE_BACK_HR_ONLY, panelRejectedRound, stageBlockReason } from './stageRules';

const stages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((stageId) => ({ stageId })); // Shortlisted … Joined, Rejected

describe('forward-only stages', () => {
  it('forward moves and skips are fine', () => {
    expect(isBackwardStage(stages, 1, 4)).toBe(false);
    expect(isBackwardStage(stages, 6, 7)).toBe(false);
    expect(isBackwardStage(stages, 8, 10)).toBe(false); // to Rejected
    expect(isBackwardStage(stages, null, 3)).toBe(false); // not in the pipeline yet
  });
  it('earlier stages and leaving Rejected are back moves', () => {
    expect(isBackwardStage(stages, 6, 5)).toBe(true);
    expect(isBackwardStage(stages, 9, 1)).toBe(true);
    expect(isBackwardStage(stages, 10, 4)).toBe(true);
  });
});

describe('paired client stages', () => {
  // Interview Scheduled / Client Submitted, Round 1 / Client Round 1, Round 2 / Client Round 2 share a step.
  const withClient = [1, 2, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10].map((stageId) => ({ stageId }));

  it('a client stage is at the same step as its pair', () => {
    expect(isBackwardStage(withClient, 3, 11)).toBe(false);
    expect(isBackwardStage(withClient, 11, 3)).toBe(false);
    expect(isBackwardStage(withClient, 11, 4)).toBe(false); // Client Submitted -> Round 1 is forward
    expect(isBackwardStage(withClient, 12, 5)).toBe(false); // pairs are independent
    expect(isBackwardStage(withClient, 13, 4)).toBe(true); // Client Round 2 -> Round 1 is back
    expect(isBackwardStage(withClient, 7, 12)).toBe(true);
  });

  it('switching inside a pair is blocked for recruiters only', () => {
    expect(isPairSwitch(4, 12)).toBe(true);
    expect(isPairSwitch(11, 3)).toBe(true);
    expect(isPairSwitch(4, 13)).toBe(false);
    expect(stageBlockReason(withClient, false, 4, 12)).toMatch(/Only the HR Manager can switch/);
    expect(stageBlockReason(withClient, true, 4, 12)).toBeNull();
    expect(stageBlockReason(withClient, false, 12, 5)).toBeNull();
    expect(stageBlockReason(withClient, false, 5, 4)).toBe(MOVE_BACK_HR_ONLY);
  });
});

describe('panel rejection', () => {
  it('finds the round a panel rejected the candidate in', () => {
    expect(panelRejectedRound([{ roundName: 'Round 1', status: 'Completed', outcome: 'Further round' }])).toBeNull();
    expect(panelRejectedRound([{ roundName: 'Round 1', status: 'Completed', outcome: 'Rejected' }])).toBe('Round 1');
    expect(panelRejectedRound([{ roundName: 'Round 2', status: 'Scheduled', outcome: null }])).toBeNull();
  });
});
