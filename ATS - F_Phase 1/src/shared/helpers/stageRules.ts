import { PAIRED_STAGE, STAGE_NAME, stageStep } from '../constants/stages';

/* Interview Pipeline forward-only rule: recruiters move candidates forward (or to Rejected); only the HR Manager can move one back.
   Paired stages (Interview Scheduled / Client Submitted, Round 1 / Client Round 1, Round 2 / Client Round 2) share a step:
   once a candidate is at one of them, only the HR Manager can switch to the other.
   (Screening & Calling and the Status tracker are not limited.) */

type StageLike = { stageId: number; sortOrder?: number };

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

/** Why a recruiter cannot pick this stage for a candidate now, or null when the move is allowed. */
export function stageBlockReason(stages: StageLike[], isHr: boolean, fromStageId: number | null, toStageId: number): string | null {
  if (isHr || fromStageId == null || fromStageId === toStageId) return null;
  if (isPairSwitch(fromStageId, toStageId)) return pairSwitchMessage(fromStageId, toStageId);
  if (isBackwardStage(stages, fromStageId, toStageId)) return MOVE_BACK_HR_ONLY;
  return null;
}

/** The round an interview panel rejected the candidate in, if any: such a candidate can only be moved to Rejected. */
export function panelRejectedRound(rounds: { roundName: string; status?: string; outcome?: string | null }[]): string | null {
  return rounds.find((r) => r.outcome === 'Rejected' && (r.status === undefined || r.status === 'Completed'))?.roundName ?? null;
}

export const panelRejectedMessage = (roundName: string) =>
  `The panel rejected the candidate in ${roundName}, so the only next step is Rejected.`;

export const MOVE_BACK_HR_ONLY = 'Only the HR Manager can move a candidate back to an earlier stage.';

export const pairSwitchMessage = (fromStageId: number, toStageId: number) =>
  `The candidate is at ${STAGE_NAME[fromStageId] ?? 'the other stage'}, so ${STAGE_NAME[toStageId] ?? 'this stage'} is not available. Only the HR Manager can switch between them.`;
