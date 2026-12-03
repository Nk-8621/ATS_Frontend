import { ApiError, http, mockDelay, useMocks } from './client';
import { mockRequisitions, mockSequence, mockUsers } from './mock/mockStore';
import { mockCurrentUser } from './users';
import type { CreateRequisitionRequest, Requisition, RequisitionStatus } from './types';

/*
  Requisition API (backend/Ats.Api)
  GET   /api/requisitions[?recruiterUserId=]        -> Requisition[] (recruiters: own only)
  POST  /api/requisitions                           <- CreateRequisitionRequest -> 201 Requisition
  PATCH /api/requisitions/{id}/status               <- { status }               -> Requisition
  PATCH /api/requisitions/{id}/recruiter            <- { recruiterUserId }      -> Requisition (HR Manager only)
*/
const live = {
  list: (recruiterUserId?: number) =>
    http.get<Requisition[]>(`/requisitions${recruiterUserId ? `?recruiterUserId=${recruiterUserId}` : ''}`),
  create: (body: CreateRequisitionRequest) => http.post<Requisition>('/requisitions', body),
  updateStatus: (requisitionId: number, status: RequisitionStatus) =>
    http.patch<Requisition>(`/requisitions/${requisitionId}/status`, { status }),
  assignRecruiter: (requisitionId: number, recruiterUserId: number) =>
    http.patch<Requisition>(`/requisitions/${requisitionId}/recruiter`, { recruiterUserId }),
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
    };
    mockRequisitions.push(created);
    return { ...created };
  },

  async updateStatus(requisitionId: number, status: RequisitionStatus): Promise<Requisition> {
    await mockDelay();
    const r = visible(requisitionId);
    r.status = status;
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

export const requisitionsApi = useMocks ? mock : live;
