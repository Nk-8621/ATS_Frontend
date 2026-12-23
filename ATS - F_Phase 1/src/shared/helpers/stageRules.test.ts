import { describe, expect, it } from 'vitest';
import { canSubmitToClient, isRejectedOutcome, CLIENT_HIRE_ONLY, clearsClient, clientNameProblem, correctionBlock, correctionKind, roundsCancelledBy, interviewStageBlock, isBackwardStage, isForwardSkip, isPairSwitch, MOVE_BACK_HR_ONLY, nextStagesOf, panelRejectedRound, readyNextStage, stageBlockReason, suggestedNextStage } from './stageRules';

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
    const done = [12, 5].map((stageId) => ({ stageId, status: 'Completed' })); // rounds held, so only the pair rule applies
    const cr1 = [{ stageId: 12, status: 'Completed' }]; // a later completed round would block the switch (corrections, 23 Dec)
    expect(stageBlockReason(withClient, false, 4, 12, cr1)).toMatch(/Only the HR Manager can switch/);
    expect(stageBlockReason(withClient, true, 4, 12, cr1)).toBeNull();
    expect(stageBlockReason(withClient, false, 12, 5, done)).toBeNull();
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

describe('one stage at a time (23 Dec)', () => {
  const all = [1, 2, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10].map((stageId) => ({ stageId }));
  it('allows only the next stage forward, on the right track', () => {
    expect(nextStagesOf(1)).toEqual([3, 11]); // Schedule Interview retired
    expect(nextStagesOf(2)).toEqual([3, 11]);
    expect(nextStagesOf(3)).toEqual([4]); // Interview Scheduled -> Round 1
    expect(nextStagesOf(11)).toEqual([12]); // Client Submitted -> Client Round 1
    expect(nextStagesOf(9)).toEqual([]);
  });
  it('treats any jump past the next stage as a skip, for everyone', () => {
    expect(isForwardSkip(all, 1, 4)).toBe(true);
    expect(isForwardSkip(all, 4, 7)).toBe(true); // Round 1 -> Selected skips Round 2 and HR Round
    expect(isForwardSkip(all, 3, 12)).toBe(true); // Interview Scheduled -> Client Round 1 changes track
    expect(isForwardSkip(all, 6, 7)).toBe(false);
    expect(isForwardSkip(all, 4, 10)).toBe(false); // Rejected is always allowed
    expect(isForwardSkip(all, 6, 2)).toBe(false); // a back move, not a skip
    expect(stageBlockReason(all, true, 1, 4)).toContain('one stage at a time'); // HR cannot skip either
    expect(stageBlockReason(all, true, 6, 2)).toBeNull(); // HR can still move back
  });
  it('suggests the next stage on the candidate\'s own track', () => {
    expect(suggestedNextStage(1)).toBe(3);
    expect(suggestedNextStage(12)).toBe(13);
    expect(suggestedNextStage(4)).toBe(5);
    expect(suggestedNextStage(10)).toBeUndefined();
  });
});

describe('interview stages follow real interviews (23 Dec)', () => {
  const all = [1, 2, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10].map((stageId) => ({ stageId }));
  const r1Done = [{ stageId: 4, status: 'Completed' }];
  it('Interview Schedule and Client Submitted are chosen by hand from Shortlisted', () => {
    // Changed 23 Dec: chosen by hand from Shortlisted, no date needed.
    expect(interviewStageBlock(all, 1, 3, [])).toBeNull();
    expect(interviewStageBlock(all, 1, 11, [])).toBeNull();
    expect(stageBlockReason(all, false, 1, 3, [])).toBeNull();
  });
  it('a round stage needs that round booked; Selected needs the HR Round completed', () => {
    expect(interviewStageBlock(all, 3, 4, [])).toContain('booked');
    expect(interviewStageBlock(all, 3, 4, [{ stageId: 4, status: 'Scheduled' }])).toBeNull(); // booked: allowed
    expect(interviewStageBlock(all, 3, 4, r1Done)).toBeNull();
    expect(interviewStageBlock(all, 6, 7, [])).toContain('HR Round');
    expect(interviewStageBlock(all, 6, 7, [{ stageId: 6, status: 'Completed' }])).toBeNull();
  });
  it('back moves and Rejected are not affected', () => {
    expect(interviewStageBlock(all, 5, 3, [])).toBeNull();
    expect(interviewStageBlock(all, 3, 10, [])).toBeNull();
  });
  it('finds the stage a completed round leads to', () => {
    expect(readyNextStage(3, r1Done)).toBe(4);
    expect(readyNextStage(4, [{ stageId: 13, status: 'Completed' }])).toBe(13);
    expect(readyNextStage(3, [])).toBeUndefined();
  });
});

describe('client stages only for client-hire requisitions (23 Dec)', () => {
  const all = [1, 2, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10].map((stageId) => ({ stageId }));
  it('in-house requisition: Client Submitted is refused for everyone, Interview Schedule is fine', () => {
    expect(stageBlockReason(all, false, 1, 11, [], false)).toBe(CLIENT_HIRE_ONLY);
    expect(stageBlockReason(all, true, 3, 11, [], false)).toBe(CLIENT_HIRE_ONLY);
    expect(stageBlockReason(all, true, 4, 12, [{ stageId: 12 }], false)).toBe(CLIENT_HIRE_ONLY);
    expect(stageBlockReason(all, false, 1, 3, [], false)).toBeNull();
  });
  it('client-hire requisition (the default): Client Submitted is allowed', () => {
    expect(stageBlockReason(all, false, 1, 11, [])).toBeNull();
    expect(stageBlockReason(all, false, 1, 11, [], true)).toBeNull();
  });
  it('client name: required, up to 150 characters, must read as a name', () => {
    expect(clientNameProblem('  ')).toMatch(/Enter the client/);
    expect(clientNameProblem('x'.repeat(151))).toMatch(/150/);
    expect(clientNameProblem('@@@')).not.toBeNull();
    expect(clientNameProblem(' Wipro ')).toBeNull();
  });
});

describe("HR Manager's corrections: back, reopen, switch (23 Dec)", () => {
  const all = [1, 2, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10].map((stageId) => ({ stageId }));
  const r1Done = { stageId: 4, status: 'Completed', feedback: 'ok', scheduledAt: '2026-12-20T11:00:00' };
  const r2Open = { stageId: 5, status: 'Scheduled', feedback: null, scheduledAt: '2026-12-28T11:00:00' };
  it('names the kind of correction', () => {
    expect(correctionKind(all, 5, 4)).toBe('back');
    expect(correctionKind(all, 10, 4)).toBe('reopen');
    expect(correctionKind(all, 3, 11)).toBe('switch');
    expect(correctionKind(all, 4, 5)).toBeNull();
    expect(correctionKind(all, 4, 10)).toBeNull();
  });
  it('never below a completed round (option c)', () => {
    expect(correctionBlock(all, 5, 3, [r1Done, r2Open])).toMatch(/Round 1 is completed/);
    expect(correctionBlock(all, 5, 4, [r1Done, r2Open])).toBeNull();
    expect(correctionBlock(all, 4, 12, [r1Done])).toMatch(/Round 1 is completed/);
    expect(stageBlockReason(all, true, 5, 1, [r1Done, r2Open])).toMatch(/Round 1 is completed/);
    expect(stageBlockReason(all, true, 5, 4, [r1Done, r2Open])).toBeNull();
  });
  it('lists the open rounds after the new stage that will be cancelled', () => {
    expect(roundsCancelledBy(all, 5, 4, [r1Done, r2Open])).toEqual([r2Open]);
    expect(roundsCancelledBy(all, 4, 5, [r1Done, r2Open])).toEqual([]);
  });
  it('reopening a Rejected candidate: a round stage only if that round is booked; Selected and later need the HR Round', () => {
    expect(stageBlockReason(all, true, 10, 4, [r1Done])).toBeNull();
    expect(stageBlockReason(all, true, 10, 5, [r1Done])).toMatch(/booked/);
    expect(stageBlockReason(all, true, 10, 8, [r1Done])).toMatch(/HR Round/);
    expect(stageBlockReason(all, true, 10, 1, [])).toBeNull();
  });
  it('clears the client when going back before Client Submitted or to the in-house track', () => {
    expect(clearsClient(11, 1)).toBe(true);
    expect(clearsClient(11, 3)).toBe(true);
    expect(clearsClient(12, 4)).toBe(true);
    expect(clearsClient(12, 11)).toBe(false);
  });
});

describe("HR's feedback form (23 Dec)", () => {
  it('Not Recommend ends the journey like Rejected did', () => {
    expect(isRejectedOutcome('Not Recommend')).toBe(true);
    expect(isRejectedOutcome('Rejected')).toBe(true);
    expect(isRejectedOutcome('Recommend')).toBe(false);
    expect(isRejectedOutcome('Strongly Recommend')).toBe(false);
    expect(panelRejectedRound([{ roundName: 'Round 1', status: 'Completed', outcome: 'Not Recommend' }])).toBe('Round 1');
    expect(panelRejectedRound([{ roundName: 'Round 1', status: 'Completed', outcome: 'Recommend' }])).toBeNull();
  });
});

describe('client submission after internal Round 1 / Round 2 (23 Dec)', () => {
  const r1 = { stageId: 4, status: 'Completed', feedback: 'ok', outcome: 'Recommend' };
  const base = { stageId: 4, isClientHire: true, submittedToClient: null, interviews: [r1] };
  it('offered after a completed, recommended internal round, before the next round is booked', () => {
    expect(canSubmitToClient(base)).toBe(true);
    expect(canSubmitToClient({ ...base, stageId: 5, interviews: [r1, { ...r1, stageId: 5 }] })).toBe(true);
  });
  it('not offered otherwise', () => {
    expect(canSubmitToClient({ ...base, isClientHire: false })).toBe(false);
    expect(canSubmitToClient({ ...base, submittedToClient: 'Wipro' })).toBe(false);
    expect(canSubmitToClient({ ...base, interviews: [{ ...r1, status: 'Held', feedback: null }] })).toBe(false);
    expect(canSubmitToClient({ ...base, interviews: [{ ...r1, outcome: 'Not Recommend' }] })).toBe(false);
    expect(canSubmitToClient({ ...base, interviews: [r1, { stageId: 5, status: 'Scheduled', feedback: null }] })).toBe(false);
    expect(canSubmitToClient({ ...base, stageId: 12, interviews: [{ ...r1, stageId: 12 }] })).toBe(false);
  });
});
