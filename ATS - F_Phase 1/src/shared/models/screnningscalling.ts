
export interface ScreeningResponse {
    applicationId: number;
    candidateId: number;
    candidateName: string;
    phone: string;
    requisitionId: number;
    reqCode: string;
    recruiterName: string | null;
    recruiterUserId: number | null;
    callStatus: string;
    screeningStatus: string;
    remark: string | null;
    /** When to call back (India local); set only with the "Call back" call status. */
    callbackAt?: string | null;
}

export interface UpdateScreeningRequest {
    applicationId: number;
    callStatusId: number;
    screeningStatusId: number;
    remark: string | null;
    callbackAt?: string | null;
}

export interface EditForm {
  callStatusId: number | '';
  screeningStatusId: number | '';
  remark: string;
  callbackAt: string;
}
