/* In-memory stand-in for the Status tracker API, used only when VITE_USE_MOCKS=true.
   Same rules the API is expected to follow (scope, stage/screening rules, KEKA only when Joined). Lost on page reload. */
import { ApiError } from '../../../models/api-error';
import { CALL_STATUSES, SCREENING_STATUSES } from '../../../constants/statuses';
import type { StatusTrackerRow, UpdateTrackerRequest } from '../../../models/common';
import { mockCurrentUser } from '../users.service';
import { mockStages } from './mockPipeline';
import { mockDelay, mockRequisitions } from './mockStore';

const STAGE = { shortlisted: 1, joined: 9, rejected: 10 };
const callName = (id: number) => CALL_STATUSES.find((s) => s.id === id)?.name ?? 'Not called';
const screenName = (id: number) => SCREENING_STATUSES.find((s) => s.id === id)?.name ?? 'Pending';
const stageName = (id: number | null) => (id == null ? null : (mockStages.find((s) => s.stageId === id)?.name ?? null));

type Row = StatusTrackerRow & { requisitionId: number };
let nextId = 300;

function row(requisitionId: number, name: string, call: number, screen: number, stage: number | null, keka = false): Row {
  const id = nextId++;
  return {
    requisitionId,
    applicationId: id,
    candidateId: id,
    candidateName: name,
    mobile: String(9848020000 + id),
    callStatusId: call,
    callStatus: callName(call),
    screeningStatusId: screen,
    screeningStatus: screenName(screen),
    stageId: stage,
    stageName: stageName(stage),
    kekaPushedOn: keka ? new Date(Date.now() - 2 * 864e5).toISOString() : null,
  };
}

const rows: Row[] = [
  row(1, 'Ravi Kumar', 2, 2, 9, true),
  row(1, 'Sneha Rao', 2, 2, 8),
  row(1, 'Imran Shaikh', 2, 2, 5),
  row(1, 'Kavya Menon', 4, 1, null),
  row(1, 'Arun Das', 1, 1, null),
  row(2, 'Divya Nair', 5, 2, 7),
  row(2, 'Karthik S', 2, 2, 3),
  row(2, 'Pooja Sharma', 2, 3, null),
  row(2, 'Vikram Singh', 3, 1, null),
  row(3, 'Suresh Babu', 2, 2, 8),
  row(3, 'Neha Gupta', 2, 2, 6),
  row(3, 'Lakshmi P', 6, 3, null),
  row(4, 'Farah Khan', 2, 2, 9),
  row(4, 'Sandeep K', 2, 2, 7),
  row(4, 'Priyanka M', 2, 2, 4),
  row(4, 'Swathi R', 1, 1, null),
  row(5, 'Harish B', 2, 2, 4),
  row(5, 'Deepa Joshi', 5, 2, 2),
  row(5, 'Tarun Nair', 1, 1, null),
];

function checkScope(requisitionId: number) {
  const me = mockCurrentUser();
  const r = mockRequisitions.find((x) => x.requisitionId === requisitionId);
  if (!r || (me.role === 'Recruiter' && r.recruiterUserId !== me.userId)) throw new ApiError(404, 'The requisition was not found.');
}

function find(applicationId: number): Row {
  const r = rows.find((x) => x.applicationId === applicationId);
  if (!r) throw new ApiError(404, 'The candidate was not found.');
  checkScope(r.requisitionId);
  return r;
}

const out = ({ requisitionId: _r, ...rest }: Row): StatusTrackerRow => ({ ...rest });

export const mockStatusTracker = {
  async list(requisitionId: number): Promise<StatusTrackerRow[]> {
    await mockDelay();
    checkScope(requisitionId);
    return rows.filter((r) => r.requisitionId === requisitionId).map(out);
  },

  async update(applicationId: number, body: UpdateTrackerRequest): Promise<StatusTrackerRow> {
    await mockDelay(150);
    const r = find(applicationId);
    // Same rules as the management prototype.
    if (body.callStatusId != null) r.callStatusId = body.callStatusId;
    if (body.screeningStatusId != null) {
      r.screeningStatusId = body.screeningStatusId;
      if (body.screeningStatusId === 3) r.stageId = STAGE.rejected; // Rejected -> stage Rejected
      else if (r.stageId === STAGE.rejected) r.stageId = STAGE.shortlisted; // back from Rejected
      if (body.screeningStatusId === 2 && r.callStatusId === 1) r.callStatusId = 2; // Shortlisted -> Connected
    }
    if (body.stageId != null) {
      r.stageId = body.stageId;
      if (body.stageId !== STAGE.rejected && body.stageId !== STAGE.shortlisted) r.screeningStatusId = 2; // interview/offer stage -> Shortlisted
      if (r.callStatusId === 1) r.callStatusId = 2; // Not called -> Connected
    }
    r.callStatus = callName(r.callStatusId);
    r.screeningStatus = screenName(r.screeningStatusId);
    r.stageName = stageName(r.stageId);
    if (r.stageId !== STAGE.joined) r.kekaPushedOn = null;
    return out(r);
  },

  async pushToKeka(applicationId: number): Promise<StatusTrackerRow> {
    await mockDelay();
    const r = find(applicationId);
    if (r.stageId !== STAGE.joined) throw new ApiError(400, 'Only a candidate who has joined can be pushed to KEKA.');
    r.kekaPushedOn = new Date().toISOString();
    return out(r);
  },
};
