import { environment } from '../../../environments/environment';
import { todayIso } from '../../helpers/dates';
import { apis } from '../../constants/apiCodes';
import { ApiError } from '../../models/api-error';
import type { CreateRequisitionRequest, Requisition, RequisitionStatus } from '../../models/common';
import { httpService } from '../http/http.service';
import { mockDelay, mockRequisitions, mockSequence, mockUsers } from './mock/mockStore';
import { mockCurrentUser } from './users.service';

/*
  Requisition API (Ats.Api - RequisitionsController)
  GET   /api/requisitions[?recruiterUserId=]        -> Requisition[] (recruiters: own only)
  POST  /api/requisitions                           <- CreateRequisitionRequest -> 201 Requisition
  PATCH /api/requisitions/{id}/status               <- { status }               -> Requisition
  PATCH /api/requisitions/{id}/recruiter            <- { recruiterUserId }      -> Requisition (HR Manager only)
*/
const live = {
  list: (recruiterUserId?: number) =>
    httpService.get<Requisition[]>(`${apis.requisitions}${recruiterUserId ? `?recruiterUserId=${recruiterUserId}` : ''}`),
  create: (body: CreateRequisitionRequest) => httpService.post<Requisition>(apis.requisitions, body),
  updateStatus: (requisitionId: number, status: RequisitionStatus) =>
    httpService.patch<Requisition>(apis.requisitionStatus(requisitionId), { status }),
  assignRecruiter: (requisitionId: number, recruiterUserId: number) =>
    httpService.patch<Requisition>(apis.requisitionRecruiter(requisitionId), { recruiterUserId }),
};

/* Sample data mode: same rules as the API (scope, HR-only reassignment). */
function visible(requisitionId: number): Requisition {
  const me = mockCurrentUser();
  const r = mockRequisitions.find((x) => x.requisitionId === requisitionId);
  if (!r || (me.role === 'Recruiter' && r.recruiterUserId !== me.userId)) {
    throw new ApiError(404, 'The requisition was not found.');
  }
  return r;
}

function recruiterName(userId: number): string {
  const u = mockUsers.find((x) => x.userId === userId && x.role === 'Recruiter');
  if (!u) throw new ApiError(400, 'Please fix the highlighted fields.', { recruiterUserId: ['Choose an active recruiter.'] });
  return u.fullName;
}

const mock = {
  async list(recruiterUserId?: number): Promise<Requisition[]> {
    await mockDelay();
    const me = mockCurrentUser();
    const owner = me.role === 'HR Manager' ? recruiterUserId : me.userId;
    return mockRequisitions
      .filter((r) => !owner || r.recruiterUserId === owner)
      .sort((a, b) => b.requisitionId - a.requisitionId)
      .map((r) => ({ ...r }));
  },

  async create(body: CreateRequisitionRequest): Promise<Requisition> {
    await mockDelay();
    const me = mockCurrentUser();
    const ownerId = me.role === 'HR Manager' ? body.recruiterUserId : me.userId;
    if (!ownerId) {
      throw new ApiError(400, 'Please fix the highlighted fields.', { recruiterUserId: ['Choose the recruiter for this requisition.'] });
    }
    const created: Requisition = {
      requisitionId: Math.max(0, ...mockRequisitions.map((r) => r.requisitionId)) + 1,
      reqCode: `REQ-${mockSequence.nextCode++}`,
      title: body.title.trim(),
      location: body.location.trim(),
      openings: body.openings,
      status: 'Open',
      recruiterUserId: ownerId,
      recruiterName: recruiterName(ownerId),
      createdOn: new Date().toISOString(),
      startDate: todayIso(),
      endDate: null,
    };
    mockRequisitions.push(created);
    return { ...created };
  },

  async updateStatus(requisitionId: number, status: RequisitionStatus): Promise<Requisition> {
    await mockDelay();
    const r = visible(requisitionId);
    r.status = status;
    r.endDate = status === 'Closed' ? todayIso() : null; // end date only while Closed
    return { ...r };
  },

  async assignRecruiter(requisitionId: number, recruiterUserId: number): Promise<Requisition> {
    await mockDelay();
    if (mockCurrentUser().role !== 'HR Manager') {
      throw new ApiError(403, 'Only the HR Manager can reassign a requisition.');
    }
    const r = visible(requisitionId);
    r.recruiterName = recruiterName(recruiterUserId);
    r.recruiterUserId = recruiterUserId;
    return { ...r };
  },
};

export const requisitionsService = environment.useMocks ? mock : live;
