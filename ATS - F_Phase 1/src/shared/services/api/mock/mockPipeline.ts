/* In-memory stand-in for the Interview Pipeline API, used only when VITE_USE_MOCKS=true.
   Same rules as the API (scope, any stage allowed, one interview per round). Lost on page reload. */
import { todayIso } from '../../../helpers/dates';
import { ApiError } from '../../../models/api-error';
import type { InterviewRound, PipelineItem, PipelineStage, SaveInterviewRequest } from '../../../models/common';
import { mockCurrentUser } from '../users.service';
import { mockDelay, mockRequisitions } from './mockStore';

export const mockStages: PipelineStage[] = [
  'Shortlisted', 'Schedule Interview', 'Interview Scheduled', 'Round 1', 'Round 2',
  'HR Round', 'Selected', 'Offered', 'Joined', 'Rejected',
].map((name, i) => ({ stageId: i + 1, name, isInterviewRound: i >= 3 && i <= 5 }));

const stageName = (id: number) => mockStages.find((s) => s.stageId === id)?.name ?? 'Shortlisted';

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

  async updateStage(applicationIds: number[], stageId: number): Promise<PipelineItem[]> {
    await mockDelay();
    const mine = visible();
    const chosen = applicationIds.map((id) => mine.find((i) => i.applicationId === id));
    if (chosen.some((c) => !c)) throw new ApiError(404, 'One or more selected candidates were not found in your pipeline.');
    chosen.forEach((c) => {
      c!.stageId = stageId;
      c!.stageName = stageName(stageId);
    });
    return chosen.map((c) => copy(c!));
  },

  async saveInterview(applicationId: number, stageId: number, body: SaveInterviewRequest): Promise<PipelineItem> {
    await mockDelay();
    const c = visible().find((i) => i.applicationId === applicationId);
    if (!c) throw new ApiError(404, 'The candidate was not found in your pipeline.');
    const round: InterviewRound = { stageId, roundName: stageName(stageId), scheduledAt: `${body.scheduledAt.slice(0, 16)}:00`, feedback: body.feedback };
    c.interviews = [...c.interviews.filter((x) => x.stageId !== stageId), round].sort((a, b) => a.stageId - b.stageId);
    return copy(c);
  },
};
