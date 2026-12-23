import { ROUND_STAGE_IDS, STAGE_NAME, STAGE_ORDER, stageStep } from '../../../constants/stages';
/* In-memory stand-in for the Interview Pipeline API, used only when VITE_USE_MOCKS=true.
   Same rules as the API (scope, forward-only stages for recruiters, one interview per round). Lost on page reload. */
import { isFutureDateTime } from '../../../helpers/dates';
import { todayIso } from '../../../helpers/dates';
import { ApiError } from '../../../models/api-error';
import type { InterviewRound, PipelineItem, PipelineStage, SaveInterviewRequest } from '../../../models/common';
import { mockCurrentUser } from '../users.service';
import { mockDelay, mockRequisitions } from './mockStore';
import { canSubmitToClient, CLIENT_HIRE_ONLY, isForwardSkip, isPairSwitch, MOVE_BACK_HR_ONLY, skipMessage } from '../../../helpers/stageRules';
import { isClientStage } from '../../../constants/stages';

export const mockStages: PipelineStage[] = STAGE_ORDER.map((id) => ({
  stageId: id,
  name: STAGE_NAME[id],
  isInterviewRound: ROUND_STAGE_IDS.includes(id),
  sortOrder: stageStep(id),
}));

const stageName = (id: number) => mockStages.find((s) => s.stageId === id)?.name ?? 'Shortlisted';

const CLIENT_HIRES: Record<number, string> = { 1: 'Acme Retail', 3: 'Globex Pharma', 4: 'Acme Retail' };

function item(applicationId: number, requisitionId: number, candidateName: string, stageId: number): PipelineItem {
  const r = mockRequisitions.find((x) => x.requisitionId === requisitionId)!;
  const first = candidateName.split(' ')[0].toLowerCase();
  const interviews: InterviewRound[] = [];
  if (stageId >= 4 && stageId <= 9) {
    interviews.push({ stageId: 4, roundName: 'Round 1', scheduledAt: `${todayIso(-3)}T11:00:00`, feedback: stageId > 4 ? 'Cleared. Good fit for the role.' : null });
  }
  return {
    applicationId,
    candidateId: applicationId,
    candidateName,
    mobile: String(9848010000 + applicationId),
    email: `${first}@mail.com`,
    requisitionId,
    reqCode: r.reqCode,
    title: r.title,
    recruiterUserId: r.recruiterUserId,
    recruiterName: r.recruiterName,
    stageId,
    stageName: stageName(stageId),
    // Sample requisitions 1, 3 and 4 are client hires (see mockJobDescriptions).
    isClientHire: CLIENT_HIRES[requisitionId] !== undefined,
    requisitionClientName: CLIENT_HIRES[requisitionId] ?? null,
    interviews,
  };
}

const items: PipelineItem[] = [
  item(1, 1, 'Ravi Kumar', 1),
  item(2, 1, 'Sneha Reddy', 4),
  item(3, 1, 'Imran Shaikh', 2),
  item(4, 4, 'Kavya Menon', 7),
  item(5, 2, 'Karthik S', 3),
  item(6, 2, 'Divya Nair', 6),
  item(7, 3, 'Suresh Babu', 8),
  item(8, 5, 'Harish B', 4),
];

function visible(): PipelineItem[] {
  const me = mockCurrentUser();
  return items.filter((i) => me.role === 'HR Manager' || i.recruiterUserId === me.userId);
}

const copy = (i: PipelineItem): PipelineItem => ({ ...i, interviews: i.interviews.map((x) => ({ ...x })) });

export const mockPipeline = {
  async list(filters: { requisitionId?: number; recruiterUserId?: number } = {}): Promise<PipelineItem[]> {
    await mockDelay();
    const me = mockCurrentUser();
    return visible()
      .filter((i) => !filters.requisitionId || i.requisitionId === filters.requisitionId)
      .filter((i) => me.role !== 'HR Manager' || !filters.recruiterUserId || i.recruiterUserId === filters.recruiterUserId)
      .sort((a, b) => a.requisitionId - b.requisitionId || a.candidateName.localeCompare(b.candidateName))
      .map(copy);
  },

  async stages(): Promise<PipelineStage[]> {
    return mockStages;
  },

  async updateStage(applicationIds: number[], stageId: number, clientName?: string): Promise<PipelineItem[]> {
    await mockDelay();
    const mine = visible();
    const chosen = applicationIds.map((id) => mine.find((i) => i.applicationId === id));
    if (chosen.some((c) => !c)) throw new ApiError(404, 'One or more selected candidates were not found in your pipeline.');
    const inHouse = isClientStage(stageId) ? chosen.filter((c) => c!.isClientHire === false) : [];
    if (inHouse.length) throw new ApiError(400, `${CLIENT_HIRE_ONLY} Not moved: ${inHouse.map((c) => c!.candidateName).join(', ')}.`);
    const skipped = chosen.filter((c) => isForwardSkip([], c!.stageId, stageId));
    if (skipped.length) throw new ApiError(400, `${skipMessage(skipped[0]!.stageId)} Not moved: ${skipped.map((c) => c!.candidateName).join(', ')}.`);
    const blocked = (c: PipelineItem) => isPairSwitch(c.stageId, stageId) || stageStep(stageId) < stageStep(c.stageId);
    if (mockCurrentUser().role !== 'HR Manager' && chosen.some((c) => blocked(c!)))
      throw new ApiError(400, `${MOVE_BACK_HR_ONLY} Not moved: ${chosen.filter((c) => blocked(c!)).map((c) => c!.candidateName).join(', ')}.`);
    chosen.forEach((c) => {
      const from = c!.stageId;
      c!.stageId = stageId;
      c!.stageName = stageName(stageId);
      if (stageId === 11) c!.submittedToClient = clientName ?? null;
      // Rejected: open interviews (no feedback yet) are cancelled, so they drop out of the list.
      if (stageId === 10) c!.interviews = c!.interviews.filter((v) => !!v.feedback || v.status === 'Completed');
      // Moved back: rounds after the new stage without feedback are cancelled.
      else if (stageStep(stageId) < stageStep(from)) c!.interviews = c!.interviews.filter((v) => stageStep(v.stageId) <= stageStep(stageId) || !!v.feedback);
    });
    return chosen.map((c) => copy(c!));
  },

  async submitToClient(applicationId: number, clientName: string): Promise<PipelineItem> {
    await mockDelay();
    const c = visible().find((i) => i.applicationId === applicationId);
    if (!c) throw new ApiError(404, 'The candidate was not found in your pipeline.');
    if (!canSubmitToClient(c)) throw new ApiError(400, 'A profile is sent to the client after a completed internal Round 1 or Round 2.');
    c.submittedToClient = clientName;
    c.submittedToClientOn = todayIso();
    return copy(c);
  },

  async saveInterview(applicationId: number, stageId: number, body: SaveInterviewRequest): Promise<PipelineItem> {
    await mockDelay();
    const c = visible().find((i) => i.applicationId === applicationId);
    if (!c) throw new ApiError(404, 'The candidate was not found in your pipeline.');
    if (body.feedback && isFutureDateTime(body.scheduledAt))
      throw new ApiError(400, 'Please correct the highlighted fields.', { feedback: ['Feedback can be added only after the interview time. Clear the feedback or correct the date.'] });
    const round: InterviewRound = { stageId, roundName: stageName(stageId), scheduledAt: `${body.scheduledAt.slice(0, 16)}:00`, feedback: body.feedback };
    c.interviews = [...c.interviews.filter((x) => x.stageId !== stageId), round].sort((a, b) => a.stageId - b.stageId);
    return copy(c);
  },
};
