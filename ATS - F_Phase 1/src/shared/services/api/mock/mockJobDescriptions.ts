/* In-memory stand-in for the Job Description API, seeded with the same data as
   database/03_sample_data.sql. Used only when VITE_USE_MOCKS=true.
   Changes last until the page is reloaded. */
import { ApiError } from '../../../models/api-error';
import { mockDelay } from './mockStore';
import { requisitionsService } from '../requisitions.service';
import type {
  CreateJobDescriptionRequest,
  JdExtract,
  JdFile,
  JdListItem,
  JobDescription,
  SaveJobDescriptionRequest,
} from '../../../models/common';

type Row = JobDescription & { recruiterName: string; openings: number; hasJd: boolean };

const empty = {
  experienceRequired: null,
  qualification: null,
  budgetRange: null,
  noticePeriod: null,
  keySkills: null,
  responsibilities: null,
  jdFile: null,
};

let nextDocumentId = 3;

const rows: Row[] = [
  {
    requisitionId: 1, reqCode: 'REQ-101', title: 'SAP HCM Consultant', recruiterName: 'Anil', openings: 2,
    hireType: 'Client', clientName: 'Acme Retail', hasJd: true,
    experienceRequired: '5-8 yrs', qualification: 'B.Tech / MCA', budgetRange: '14-20 LPA', noticePeriod: 'Up to 30 days',
    keySkills: 'SAP HCM, Payroll, Fiori, SuccessFactors',
    responsibilities: 'Configure and support SAP HCM modules; run payroll cycles; coordinate with client stakeholders on change requests.',
    jdFile: { documentId: 1, fileName: 'JD_REQ-101_SAP_HCM.pdf' },
  },
  {
    requisitionId: 2, reqCode: 'REQ-102', title: 'Power BI Developer', recruiterName: 'Priya', openings: 1,
    hireType: 'Internal', clientName: null, hasJd: true,
    experienceRequired: '3-5 yrs', qualification: 'Any graduate', budgetRange: '8-12 LPA', noticePeriod: 'Up to 30 days',
    keySkills: 'Power BI, DAX, SQL, data modelling',
    responsibilities: 'Build and maintain HR and finance dashboards; automate refreshes; gather reporting requirements.',
    jdFile: null,
  },
  {
    requisitionId: 3, reqCode: 'REQ-103', title: 'Business Analyst', recruiterName: 'Kiran', openings: 3,
    hireType: 'Client', clientName: 'Globex Pharma', hasJd: true,
    experienceRequired: '4-7 yrs', qualification: 'MBA / B.Tech', budgetRange: '12-18 LPA', noticePeriod: 'Up to 45 days',
    keySkills: 'Requirement gathering, SAP functional, UAT',
    responsibilities: 'Document business requirements, prepare functional specs, run UAT and support go-live.',
    jdFile: { documentId: 2, fileName: 'JD_REQ-103_BA.pdf' },
  },
  {
    requisitionId: 4, reqCode: 'REQ-104', title: 'SAP Fiori Developer', recruiterName: 'Anil', openings: 2,
    hireType: 'Client', clientName: 'Acme Retail', hasJd: false, ...empty,
  },
  {
    requisitionId: 5, reqCode: 'REQ-105', title: 'HR Executive', recruiterName: 'Priya', openings: 1,
    hireType: 'Internal', clientName: null, hasJd: false, ...empty,
  },
];

function find(requisitionId: number): Row {
  const row = rows.find((r) => r.requisitionId === requisitionId);
  if (!row) throw new ApiError(404, 'The requisition was not found.');
  return row;
}

function toDetail(row: Row): JobDescription {
  const { recruiterName: _r, openings: _o, hasJd: _h, ...detail } = row;
  return { ...detail, jdFile: detail.jdFile ? { ...detail.jdFile } : null };
}

/** JD key skills of a requisition, or null when it has no JD (used by the ATS score mock). */
export function mockJdSkills(requisitionId: number): string[] | null {
  const row = rows.find((r) => r.requisitionId === requisitionId);
  if (!row?.hasJd) return null;
  return (row.keySkills ?? '').split(/[,;\n|]/).map((s) => s.trim()).filter(Boolean);
}

export const mockJobDescriptions = {
  async list(): Promise<JdListItem[]> {
    await mockDelay();
    return rows.map((r) => ({
      requisitionId: r.requisitionId,
      reqCode: r.reqCode,
      title: r.title,
      recruiterName: r.recruiterName,
      hireType: r.hireType,
      clientName: r.clientName,
      openings: r.openings,
      hasJd: r.hasJd,
      jdFileName: r.jdFile?.fileName ?? null,
    }));
  },

  /** "Add new": creates the requisition (sample data) and its JD together. */
  async create(body: CreateJobDescriptionRequest): Promise<JobDescription> {
    const { title, location, openings, recruiterUserId, ...jd } = body;
    const r = await requisitionsService.create({ title, location, openings, recruiterUserId });
    const row: Row = {
      requisitionId: r.requisitionId,
      reqCode: r.reqCode,
      title: r.title,
      recruiterName: r.recruiterName,
      openings: r.openings,
      ...empty,
      ...jd,
      clientName: jd.hireType === 'Client' ? jd.clientName : null,
      hasJd: true,
      jdFile: null,
    };
    rows.unshift(row);
    return toDetail(row);
  },

  async get(requisitionId: number): Promise<JobDescription> {
    await mockDelay();
    return toDetail(find(requisitionId));
  },

  async save(requisitionId: number, body: SaveJobDescriptionRequest): Promise<JobDescription> {
    await mockDelay();
    const row = find(requisitionId);
    Object.assign(row, body, {
      clientName: body.hireType === 'Client' ? body.clientName : null,
      hasJd: true,
    });
    return toDetail(row);
  },

  async uploadFile(requisitionId: number, file: File): Promise<JdFile> {
    await mockDelay();
    const row = find(requisitionId);
    row.jdFile = { documentId: nextDocumentId++, fileName: file.name };
    return { ...row.jdFile };
  },

  async getFile(requisitionId: number): Promise<{ blob: Blob; fileName: string | null }> {
    await mockDelay();
    const row = find(requisitionId);
    if (!row.jdFile) throw new ApiError(404, 'No JD file is attached to this requisition.');
    return { blob: new Blob(['Sample JD (demo data)'], { type: 'text/plain' }), fileName: row.jdFile.fileName };
  },

  /** Sample-data mode: pretends the file lists these skills and duties. */
  async extract(file: File): Promise<JdExtract> {
    await mockDelay();
    if (!/\.(pdf|docx)$/i.test(file.name)) throw new ApiError(400, 'Please correct the highlighted fields.', { file: ['Key skills and responsibilities can be read from PDF or DOCX files.'] });
    return {
      keySkills: 'C#, .NET Core, SQL Server, REST APIs',
      responsibilities: 'Build and maintain web APIs\nWrite unit tests\nReview code with the team',
      foundFields: ['keySkills', 'responsibilities'],
      hasText: true,
    };
  },
};
