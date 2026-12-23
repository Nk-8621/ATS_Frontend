/*
  Pipeline stage ids (from 02_reference_data.sql and 12_client_stages.sql).
  The three client stages are alternatives to Interview Scheduled, Round 1 and Round 2: each pair shares one step of the
  pipeline and a candidate goes through only one stage of a pair. Both stages of a pair stay in every list; once a
  candidate is at one of them the other is disabled (only the HR Manager can switch).
*/
export const STAGE = {
  Shortlisted: 1,
  ScheduleInterview: 2,
  InterviewScheduled: 3,
  Round1: 4,
  Round2: 5,
  HrRound: 6,
  Selected: 7,
  Offered: 8,
  Joined: 9,
  Rejected: 10,
  ClientSubmitted: 11,
  ClientRound1: 12,
  ClientRound2: 13,
} as const;

export const STAGE_NAME: Record<number, string> = {
  1: 'Shortlisted',
  2: 'Schedule Interview',
  3: 'Interview Schedule',
  4: 'Round 1',
  5: 'Round 2',
  6: 'HR Round',
  7: 'Selected',
  8: 'Offered',
  9: 'Joined',
  10: 'Rejected',
  11: 'Client Submitted',
  12: 'Client Round 1',
  13: 'Client Round 2',
};

/** Stage id from its name (e.g. 'Client Round 1' -> 12). */
export const STAGE_ID_BY_NAME: Record<string, number> = Object.fromEntries(Object.entries(STAGE_NAME).map(([id, name]) => [name, Number(id)]));

/** Pipeline step of each stage (the SortOrder in the database): paired stages share a step. */
export const STAGE_STEP: Record<number, number> = { 1: 1, 2: 2, 3: 3, 11: 3, 4: 4, 12: 4, 5: 5, 13: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10 };

/** All stages in pipeline order, each client stage right after the stage it pairs with. */
/** Schedule Interview (2) is retired (23 Dec) and no longer listed; older records may still show its name. */
export const STAGE_ORDER = [1, 3, 11, 4, 12, 5, 13, 6, 7, 8, 9, 10];

/** The other stage of a pair, if the stage has one. */
export const PAIRED_STAGE: Record<number, number> = { 3: 11, 11: 3, 4: 12, 12: 4, 5: 13, 13: 5 };

/** Bookable interview rounds in pipeline order. */
export const ROUND_STAGE_IDS = [4, 12, 5, 13, 6];

/** Interview step of a round (1-3): Round 1 / Client Round 1, Round 2 / Client Round 2, HR Round. 0 if not a round. */
export const roundLevel = (stageId: number): number => ({ 4: 1, 12: 1, 5: 2, 13: 2, 6: 3 })[stageId] ?? 0;

/** The rounds of one interview step: internal first, client second. */
export const roundsAtLevel = (level: number): number[] => ({ 1: [4, 12], 2: [5, 13], 3: [6] })[level] ?? [];

/** Short label for round chips: R1, CR1, R2, CR2, HR. */
export const ROUND_SHORT: Record<number, string> = { 4: 'R1', 12: 'CR1', 5: 'R2', 13: 'CR2', 6: 'HR' };

export const isClientStage = (stageId: number | null | undefined) => stageId != null && stageId >= 11 && stageId <= 13;

/** Interview Scheduled / Client Submitted up to HR Round. */
export const isInInterview = (stageId: number | null | undefined) =>
  stageId != null && ((stageId >= 3 && stageId <= 6) || isClientStage(stageId));

/** Shortlisted up to HR Round, client stages included: interviews can be booked (booking Round 1 moves the candidate to Interview Scheduled). */
export const isInterviewPhase = (stageId: number | null | undefined) =>
  stageId != null && ((stageId >= 1 && stageId <= 6) || isClientStage(stageId));

/** Pipeline step of a stage id (falls back to the id for unknown stages). */
export const stageStep = (stageId: number) => STAGE_STEP[stageId] ?? stageId;
