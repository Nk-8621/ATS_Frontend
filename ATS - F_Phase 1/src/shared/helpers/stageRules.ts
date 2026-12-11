/* Interview Pipeline forward-only rule: recruiters move candidates forward (or to Rejected); only the HR Manager can move one back.
   (Screening & Calling and the Status tracker are not limited.) */

/** True if going from one stage to another is a step back (stages are in pipeline order; Rejected is last). */
export function isBackwardStage(stages: { stageId: number }[], fromStageId: number | null, toStageId: number): boolean {
  if (fromStageId == null) return false;
  const from = stages.findIndex((s) => s.stageId === fromStageId);
  const to = stages.findIndex((s) => s.stageId === toStageId);
  return from >= 0 && to >= 0 && to < from;
}

export const MOVE_BACK_HR_ONLY = 'Only the HR Manager can move a candidate back to an earlier stage.';
