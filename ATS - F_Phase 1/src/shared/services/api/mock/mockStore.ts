/* Shared in-memory data for sample data mode (VITE_USE_MOCKS=true).
   Mirrors database/03_sample_data.sql. Lost on page reload. */
import { todayIso } from '../../../helpers/dates';
import type { Requisition, UserSummary } from '../../../models/common';

export const mockUsers: UserSummary[] = [
  { userId: 1, fullName: 'HR Manager', role: 'HR Manager' },
  { userId: 2, fullName: 'Anil', role: 'Recruiter' },
  { userId: 3, fullName: 'Priya', role: 'Recruiter' },
  { userId: 4, fullName: 'Kiran', role: 'Recruiter' },
];

const seededOn = new Date().toISOString();

export const mockRequisitions: Requisition[] = [
  { requisitionId: 1, reqCode: 'REQ-101', title: 'SAP HCM Consultant', location: 'Hyderabad', openings: 2, status: 'Open', recruiterUserId: 2, recruiterName: 'Anil', createdOn: seededOn, startDate: todayIso(-30), endDate: null },
  { requisitionId: 2, reqCode: 'REQ-102', title: 'Power BI Developer', location: 'Hyderabad', openings: 1, status: 'Open', recruiterUserId: 3, recruiterName: 'Priya', createdOn: seededOn, startDate: todayIso(-21), endDate: null },
  { requisitionId: 3, reqCode: 'REQ-103', title: 'Business Analyst', location: 'Bengaluru', openings: 3, status: 'Open', recruiterUserId: 4, recruiterName: 'Kiran', createdOn: seededOn, startDate: todayIso(-14), endDate: null },
  { requisitionId: 4, reqCode: 'REQ-104', title: 'SAP Fiori Developer', location: 'Hyderabad', openings: 2, status: 'Open', recruiterUserId: 2, recruiterName: 'Anil', createdOn: seededOn, startDate: todayIso(-10), endDate: null },
  { requisitionId: 5, reqCode: 'REQ-105', title: 'HR Executive', location: 'Hyderabad', openings: 1, status: 'Open', recruiterUserId: 3, recruiterName: 'Priya', createdOn: seededOn, startDate: todayIso(-3), endDate: null },
];

export const mockSequence = { nextCode: 106 };

/** Small delay so loading states are visible in sample data mode. */
export const mockDelay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
