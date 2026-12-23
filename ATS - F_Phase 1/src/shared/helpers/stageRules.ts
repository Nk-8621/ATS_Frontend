import { isClientStage, PAIRED_STAGE, STAGE, STAGE_NAME, stageStep } from '../constants/stages';
import { textProblem } from '../validators/textRules';

/* Interview Pipeline rules (agreed 23 Dec): a candidate moves one stage at a time, to the next stage only, or to Rejected
   from any stage; every round is mandatory. This applies to everyone, the HR Manager included.
   Recruiters cannot go back; only the HR Manager can move one back.
   Paired stages (Interview Scheduled / Client Submitted, Round 1 / Client Round 1, Round 2 / Client Round 2) share a step:
   once a candidate is at one of them, only the HR Manager can switch to the other.
   (Screening & Calling and the Status tracker are not limited.) */

type StageLike = { stageId: number; sortOrder?: number };
/** An interview round as the screens have it (pipeline rounds or candidate rounds). */
type RoundLike = { stageId: number; status?: string; feedback?: string | null; scheduledAt?: string };

/** A round that was held and has all its feedback in (sample-data rows have no status: feedback means done). */
export const isRoundCompleted = (r: RoundLike) => r.status === 'Completed' || (r.status === undefined && !!r.feedback);

/**
 * Interview stages follow real interviews (agreed 23 Dec): booking a round moves the candidate to that round's stage
 * (Round 1 … HR Round); Selected only after the HR Round feedback is complete. Interview Schedule / Client Submitted are chosen by hand from Shortlisted,
 * no date needed; Round 1 is booked from there. Applies to everyone moving forward; the HR Manager's back moves are not affected.
 */
export function interviewStageBlock(stages: StageLike[], fromStageId: number | null, toStageId: number, rounds: RoundLike[]): string | null {
  // Back moves are the HR Manager's corrections; reopening a Rejected candidate is checked like a forward move.
  if (fromStageId === toStageId || (isBackwardStage(stages, fromStageId, toStageId) && fromStageId !== STAGE.Rejected)) return null;
  const done = (stageId: number) => rounds.some((r) => r.stageId === stageId && isRoundCompleted(r));
  // Booking a round moves the candidate to it (agreed 23 Dec); by hand only when that round is already booked (corrections).
  if (roundLevelOf(toStageId) > 0 && !rounds.some((r) => r.stageId === toStageId)) return `${STAGE_NAME[toStageId]} is set when that round is booked. Use Schedule ${STAGE_NAME[toStageId]}.`;
  if ((toStageId === STAGE.Selected || toStageId === STAGE.Offered || toStageId === STAGE.Joined) && !done(STAGE.HrRound))
    return `${STAGE_NAME[toStageId]} can be chosen once the HR Round is held and all its feedback is in.`;
  return null;
}
const roundLevelOf = (stageId: number) => ({ [STAGE.Round1]: 1, [STAGE.ClientRound1]: 1, [STAGE.Round2]: 2, [STAGE.ClientRound2]: 2, [STAGE.HrRound]: 3 })[stageId] ?? 0;

/** The next stage the candidate is ready for because its round is completed (used to catch older records up). */
export const readyNextStage = (fromStageId: number | null, rounds: RoundLike[]): number | undefined =>
  nextStagesOf(fromStageId).find((s) => interviewStageBlock([], fromStageId, s, rounds) === null);

/** The stages a candidate may move forward to from each stage (Rejected is always allowed and is not listed).
    The track is kept: Interview Scheduled leads to Round 1 and Client Submitted to Client Round 1. */
const NEXT_STAGES: Record<number, number[]> = {
  // Schedule Interview is retired (23 Dec): from Shortlisted the recruiter picks Interview Schedule or Client Submitted.
  [STAGE.Shortlisted]: [STAGE.InterviewScheduled, STAGE.ClientSubmitted],
  [STAGE.ScheduleInterview]: [STAGE.InterviewScheduled, STAGE.ClientSubmitted],
  [STAGE.InterviewScheduled]: [STAGE.Round1],
  [STAGE.ClientSubmitted]: [STAGE.ClientRound1],
  [STAGE.Round1]: [STAGE.Round2, STAGE.ClientRound2],
  [STAGE.ClientRound1]: [STAGE.Round2, STAGE.ClientRound2],
  [STAGE.Round2]: [STAGE.HrRound],
  [STAGE.ClientRound2]: [STAGE.HrRound],
  [STAGE.HrRound]: [STAGE.Selected],
  [STAGE.Selected]: [STAGE.Offered],
  [STAGE.Offered]: [STAGE.Joined],
  [STAGE.Joined]: [],
  [STAGE.Rejected]: [],
};

/** The next stage(s) after this one, not counting Rejected. */
export const nextStagesOf = (fromStageId: number | null): number[] => (fromStageId == null ? [STAGE.Shortlisted] : NEXT_STAGES[fromStageId] ?? []);

/** The one next stage to suggest (buttons): the next stage on the candidate's own track (client or internal). */
export function suggestedNextStage(fromStageId: number | null): number | undefined {
  const options = nextStagesOf(fromStageId);
  const client = fromStageId != null && isClientStage(fromStageId);
  return options.find((s) => isClientStage(s) === client) ?? options[0];
}

/** True if the move goes forward past the next stage (skipping stages in between). Rejected never counts as a skip. */
export function isForwardSkip(stages: StageLike[], fromStageId: number | null, toStageId: number): boolean {
  if (fromStageId === toStageId || toStageId === STAGE.Rejected) return false;
  if (nextStagesOf(fromStageId).includes(toStageId)) return false;
  return !isBackwardStage(stages, fromStageId, toStageId) && !isPairSwitch(fromStageId, toStageId);
}

export const skipMessage = (fromStageId: number | null) => {
  const next = nextStagesOf(fromStageId).map((s) => STAGE_NAME[s]);
  return next.length
    ? `Move one stage at a time: the next stage is ${next.join(' or ')} (or Rejected).`
    : 'This is the final stage; the candidate can only be moved to Rejected.';
};

const stepOf = (stages: StageLike[], stageId: number) => stages.find((s) => s.stageId === stageId)?.sortOrder ?? stageStep(stageId);

/** True if going from one stage to another is a step back (by pipeline step; Rejected is last). */
export function isBackwardStage(stages: StageLike[], fromStageId: number | null, toStageId: number): boolean {
  if (fromStageId == null) return false;
  return stepOf(stages, toStageId) < stepOf(stages, fromStageId);
}

/** True if the move switches a candidate to the other stage of a pair (e.g. Round 1 to Client Round 1). */
export function isPairSwitch(fromStageId: number | null, toStageId: number): boolean {
  return fromStageId != null && PAIRED_STAGE[fromStageId] === toStageId;
}

/* The HR Manager's corrections (agreed 23 Dec): moving back, reopening a Rejected candidate, or switching to the paired stage.
   Never below a round that is completed; the open rounds after the new stage are cancelled; a warning is shown first. */
export type CorrectionKind = 'back' | 'reopen' | 'switch';

export function correctionKind(stages: StageLike[], fromStageId: number | null, toStageId: number): CorrectionKind | null {
  if (fromStageId == null || fromStageId === toStageId || toStageId === STAGE.Rejected) return null;
  if (fromStageId === STAGE.Rejected) return 'reopen';
  if (isPairSwitch(fromStageId, toStageId)) return 'switch';
  return isBackwardStage(stages, fromStageId, toStageId) ? 'back' : null;
}

/** A round after the new stage: a later step, or the other round of the same step. */
const isAfterStage = (stages: StageLike[], roundStageId: number, toStageId: number) => {
  const r = stepOf(stages, roundStageId);
  const t = stepOf(stages, toStageId);
  return r > t || (r === t && roundStageId !== toStageId);
};

/** Why a correction is not allowed: it would go below a completed round. */
export function correctionBlock(stages: StageLike[], fromStageId: number | null, toStageId: number, rounds: RoundLike[]): string | null {
  if (!correctionKind(stages, fromStageId, toStageId)) return null;
  const done = rounds.find((r) => isAfterStage(stages, r.stageId, toStageId) && isRoundCompleted(r));
  return done ? `${STAGE_NAME[done.stageId]} is completed, so the candidate can only go back to ${STAGE_NAME[done.stageId]} or a later stage.` : null;
}

/** The open rounds (scheduled or held, no feedback) that a correction cancels. */
export function roundsCancelledBy<R extends RoundLike>(stages: StageLike[], fromStageId: number | null, toStageId: number, rounds: R[]): R[] {
  if (!correctionKind(stages, fromStageId, toStageId)) return [];
  return rounds.filter((r) => isAfterStage(stages, r.stageId, toStageId) && (r.status === 'Scheduled' || r.status === 'Held'));
}

/** True when the move clears the client name: back to Shortlisted / Interview Schedule, or switched to the in-house track. */
export const clearsClient = (fromStageId: number | null, toStageId: number) =>
  toStageId === STAGE.Shortlisted || toStageId === STAGE.InterviewScheduled || (isPairSwitch(fromStageId, toStageId) && !isClientStage(toStageId));

/** Client Submitted and the client rounds are only for client-hire requisitions, for everyone (agreed 23 Dec). */
export const CLIENT_HIRE_ONLY = 'Client Submitted and client rounds are only for client-hire requisitions. This requisition is an in-house hire.';
export const clientHireBlock = (toStageId: number, clientHire: boolean): string | null => (!clientHire && isClientStage(toStageId) ? CLIENT_HIRE_ONLY : null);

/** The client a profile is sent to (moving to Client Submitted): required, up to 150 characters, the text rule. */
export const clientNameProblem = (value: string): string | null => {
  const v = value.trim();
  if (!v) return 'Enter the client the profile is sent to.';
  if (v.length > 150) return 'Keep the client name under 150 characters.';
  return textProblem(v, 'text');
};

/** Why a recruiter cannot pick this stage for a candidate now, or null when the move is allowed.
    clientHire: false when the requisition is an in-house hire (no Client Submitted / client rounds). */
export function stageBlockReason(stages: StageLike[], isHr: boolean, fromStageId: number | null, toStageId: number, rounds: RoundLike[] = [], clientHire = true): string | null {
  if (fromStageId === toStageId) return null;
  const hireBlock = clientHireBlock(toStageId, clientHire);
  if (hireBlock) return hireBlock;
  if (isForwardSkip(stages, fromStageId, toStageId)) return skipMessage(fromStageId);
  const interviewBlock = interviewStageBlock(stages, fromStageId, toStageId, rounds);
  if (interviewBlock) return interviewBlock;
  const correction = correctionBlock(stages, fromStageId, toStageId, rounds);
  if (correction) return correction;
  if (isHr || fromStageId == null) return null;
  if (isPairSwitch(fromStageId, toStageId)) return pairSwitchMessage(fromStageId, toStageId);
  if (isBackwardStage(stages, fromStageId, toStageId)) return MOVE_BACK_HR_ONLY;
  return null;
}

/**
 * Can the profile be sent to the client now (agreed 23 Dec)? After a completed, recommended internal Round 1 or Round 2,
 * on a client-hire requisition, before the next round is booked and if it was not sent already.
 * After Round 1 the client's round is Client Round 2; after Round 2 the HR Round is the client's manager round.
 */
export function canSubmitToClient(i: {
  stageId: number;
  isClientHire?: boolean;
  submittedToClient?: string | null;
  interviews: { stageId: number; status?: string; feedback?: string | null; outcome?: string | null }[];
}): boolean {
  if (i.isClientHire === false || i.submittedToClient) return false;
  if (i.stageId !== STAGE.Round1 && i.stageId !== STAGE.Round2) return false;
  const round = i.interviews.find((r) => r.stageId === i.stageId);
  if (!round || !isRoundCompleted(round) || isRejectedOutcome(round.outcome)) return false;
  return !i.interviews.some((r) => roundLevelOf(r.stageId) > roundLevelOf(i.stageId));
}

/** A panel result that ends the journey: "Not Recommend" (HR's form, 23 Dec) or "Rejected" (feedback given before). */
export const isRejectedOutcome = (outcome: string | null | undefined) => outcome === 'Not Recommend' || outcome === 'Rejected';

/** The round an interview panel rejected the candidate in, if any: such a candidate can only be moved to Rejected. */
export function panelRejectedRound(rounds: { roundName: string; status?: string; outcome?: string | null }[]): string | null {
  return rounds.find((r) => isRejectedOutcome(r.outcome) && (r.status === undefined || r.status === 'Completed'))?.roundName ?? null;
}

export const panelRejectedMessage = (roundName: string) =>
  `The panel rejected the candidate in ${roundName}, so the only next step is Rejected.`;

export const MOVE_BACK_HR_ONLY = 'Only the HR Manager can move a candidate back to an earlier stage.';

export const pairSwitchMessage = (fromStageId: number, toStageId: number) =>
  `The candidate is at ${STAGE_NAME[fromStageId] ?? 'the other stage'}, so ${STAGE_NAME[toStageId] ?? 'this stage'} is not available. Only the HR Manager can switch between them.`;
