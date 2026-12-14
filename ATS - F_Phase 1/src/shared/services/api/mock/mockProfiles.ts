/* In-memory stand-in for the Profiles API, used only when VITE_USE_MOCKS=true.
   Same rules as the API (scope, duplicate mobile/email). Changes last until the page is reloaded. */
import { ApiError } from '../../../models/api-error';
import type { AtsScore, CandidateProfile, ResumeExtract, CandidateSource, DocumentFile, GenerateAtsScoresResponse, SaveProfileRequest } from '../../../models/common';
import { mockJdSkills } from './mockJobDescriptions';
import { mockCurrentUser } from '../users.service';
import { mockDelay, mockRequisitions } from './mockStore';
import type { FileContent } from '../../http/http.service';

/** Files uploaded in sample data mode, so they can be viewed again (lost on reload). */
const uploaded = new Map<number, File>();

/** Stand-in page for seeded sample files (no real file exists). */
function sampleFile(title: string, p: CandidateProfile): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="794" height="1123" viewBox="0 0 794 1123"><rect width="794" height="1123" fill="#fff"/><text x="60" y="110" font-family="Segoe UI,Arial" font-size="30" font-weight="700" fill="#111">${p.fullName}</text><text x="60" y="150" font-family="Segoe UI,Arial" font-size="16" fill="#555">${p.mobile} · ${p.email}</text><line x1="60" y1="180" x2="734" y2="180" stroke="#ddd"/><text x="60" y="230" font-family="Segoe UI,Arial" font-size="18" fill="#333">${title} (sample data mode)</text><text x="60" y="265" font-family="Segoe UI,Arial" font-size="15" fill="#777">Upload a real file with Edit to see it here.</text></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

export const mockSources: CandidateSource[] = [
  { sourceId: 1, name: 'Manual upload' },
  { sourceId: 2, name: 'Naukri' },
  { sourceId: 3, name: 'LinkedIn' },
  { sourceId: 4, name: 'Referral' },
  { sourceId: 5, name: 'Walk-in' },
  { sourceId: 6, name: 'Other' },
  { sourceId: 7, name: 'CSV upload' },
];

const seededOn = new Date().toISOString();
let nextId = 100;
let nextDocId = 500;

function seed(requisitionId: number, candidateId: number, fullName: string, exp: number, ctc: number | null): CandidateProfile {
  const first = fullName.split(' ')[0].toLowerCase();
  return {
    applicationId: candidateId,
    candidateId,
    requisitionId,
    fullName,
    mobile: String(9848010000 + candidateId),
    email: `${first}@mail.com`,
    experienceYrs: exp,
    location: 'Hyderabad',
    qualification: 'B.Tech',
    ctcLpa: ctc,
    sourceId: 2,
    sourceName: 'Naukri',
    resume: { documentId: 400 + candidateId, fileName: `${first}_resume.pdf` },
    pan: null,
    createdOn: seededOn,
  };
}

const profiles: CandidateProfile[] = [
  seed(1, 1, 'Ravi Kumar', 6, 14),
  seed(1, 2, 'Sneha Reddy', 4.5, 9.5),
  seed(2, 3, 'Arjun Mehta', 3, 7),
  seed(4, 4, 'Divya Nair', 0, null),
];

function visibleRequisition(requisitionId: number) {
  const me = mockCurrentUser();
  const r = mockRequisitions.find((x) => x.requisitionId === requisitionId);
  if (!r || (me.role === 'Recruiter' && r.recruiterUserId !== me.userId)) {
    throw new ApiError(404, 'The requisition was not found.');
  }
  return r;
}

function find(requisitionId: number, candidateId: number): CandidateProfile {
  visibleRequisition(requisitionId);
  const p = profiles.find((x) => x.requisitionId === requisitionId && x.candidateId === candidateId);
  if (!p) throw new ApiError(404, 'The profile was not found on this requisition.');
  return p;
}

function checkDuplicates(body: SaveProfileRequest, exceptCandidateId?: number) {
  const errors: Record<string, string[]> = {};
  const others = profiles.filter((p) => p.candidateId !== exceptCandidateId);
  if (others.some((p) => p.mobile === body.mobile)) errors.mobile = ['A profile with this mobile number already exists.'];
  if (others.some((p) => p.email.toLowerCase() === body.email.toLowerCase())) errors.email = ['A profile with this email already exists.'];
  if (Object.keys(errors).length) throw new ApiError(400, 'A profile with this mobile or email already exists.', errors);
}

function apply(p: CandidateProfile, body: SaveProfileRequest) {
  Object.assign(p, body, {
    email: body.email.toLowerCase(),
    sourceName: mockSources.find((s) => s.sourceId === body.sourceId)?.name ?? 'Manual upload',
  });
}

export const mockProfiles = {
  /** Sample data mode: no real reading; returns sample details so the flow can be tried. */
  async extractResume(file: File): Promise<ResumeExtract> {
    await mockDelay();
    const name = file.name.replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\b(resume|cv)\b/gi, '').trim();
    return {
      fullName: name || null, mobile: null, email: null, experienceYrs: 4, ctcLpa: 9, expectedCtcLpa: 12, noticePeriod: '30 days',
      currentCompany: 'Sample Technologies', location: 'Hyderabad', qualification: 'B.Tech', skills: null, yearOfPassing: 2020,
      foundFields: [...(name ? ['fullName'] : []), 'experienceYrs', 'ctcLpa', 'expectedCtcLpa', 'noticePeriod', 'currentCompany', 'location', 'qualification'],
      hasText: true,
    };
  },
  async list(requisitionId: number): Promise<CandidateProfile[]> {
    await mockDelay();
    visibleRequisition(requisitionId);
    return profiles
      .filter((p) => p.requisitionId === requisitionId)
      .sort((a, b) => b.applicationId - a.applicationId)
      .map((p) => ({ ...p, atsScore: scoreOf(p) }));
  },

  async sources(): Promise<CandidateSource[]> {
    return mockSources;
  },

  async add(requisitionId: number, body: SaveProfileRequest): Promise<CandidateProfile> {
    await mockDelay();
    visibleRequisition(requisitionId);
    checkDuplicates(body);
    const id = nextId++;
    const created: CandidateProfile = {
      ...seed(requisitionId, id, body.fullName, body.experienceYrs, body.ctcLpa),
      resume: null,
      createdOn: new Date().toISOString(),
    };
    apply(created, body);
    profiles.push(created);
    return { ...created };
  },

  async update(requisitionId: number, candidateId: number, body: SaveProfileRequest): Promise<CandidateProfile> {
    await mockDelay();
    const p = find(requisitionId, candidateId);
    checkDuplicates(body, candidateId);
    apply(p, body);
    return { ...p };
  },

  async uploadResume(requisitionId: number, candidateId: number, file: File): Promise<DocumentFile> {
    await mockDelay();
    const p = find(requisitionId, candidateId);
    p.resume = { documentId: nextDocId++, fileName: file.name };
    uploaded.set(p.resume.documentId, file);
    return { ...p.resume };
  },

  async uploadPan(requisitionId: number, candidateId: number, file: File): Promise<DocumentFile> {
    await mockDelay();
    const p = find(requisitionId, candidateId);
    p.pan = { documentId: nextDocId++, fileName: file.name };
    uploaded.set(p.pan.documentId, file);
    return { ...p.pan };
  },

  async getResume(requisitionId: number, candidateId: number): Promise<FileContent> {
    await mockDelay();
    const p = find(requisitionId, candidateId);
    if (!p.resume) throw new ApiError(404, 'No resume is attached to this profile.');
    return { blob: uploaded.get(p.resume.documentId) ?? sampleFile('Resume', p), fileName: p.resume.fileName };
  },

  async getPan(requisitionId: number, candidateId: number): Promise<FileContent> {
    await mockDelay();
    const p = find(requisitionId, candidateId);
    if (!p.pan) throw new ApiError(404, 'No PAN copy is attached to this profile.');
    return { blob: uploaded.get(p.pan.documentId) ?? sampleFile('PAN copy', p), fileName: p.pan.fileName };
  },
};

/* ---------- ATS score (stand-in for the Data Science scoring app) ----------
   Pending for ~3 s, Processing for ~4 s, then Done with a score worked out from the JD skills.
   A resume named with "bad" fails, to show the Failed state. */
type MockRequest = { applicationId: number; requestedAt: number; resumeId: number; failed: boolean };
const requests: MockRequest[] = [];
const lastDone = new Map<number, { score: number; skills: string[]; at: number; resumeId: number }>();

function scoreOf(p: CandidateProfile): AtsScore | null {
  const mine = requests.filter((x) => x.applicationId === p.applicationId);
  const r = mine[mine.length - 1];
  if (!r) return null;
  const age = Date.now() - r.requestedAt;
  let status: AtsScore['status'] = age < 3000 ? 'Pending' : age < 7000 ? 'Processing' : r.failed ? 'Failed' : 'Done';
  if (status === 'Done' && lastDone.get(p.applicationId)?.at !== r.requestedAt) {
    const skills = mockJdSkills(p.requisitionId) ?? [];
    const matched = skills.filter((_, i) => (p.candidateId + i) % 3 !== 0);
    const score = skills.length ? Math.round((40 + (55 * matched.length) / skills.length + (p.candidateId % 5)) * 10) / 10 : 50;
    lastDone.set(p.applicationId, { score: Math.min(score, 100), skills: matched, at: r.requestedAt, resumeId: r.resumeId });
  }
  const done = lastDone.get(p.applicationId);
  return {
    applicationId: p.applicationId,
    status,
    requestedOn: new Date(r.requestedAt).toISOString(),
    failReason: status === 'Failed' ? 'Resume file could not be read.' : null,
    score: done?.score ?? null,
    matchedSkills: done?.skills ?? [],
    scoredOn: done ? new Date(done.at + 7000).toISOString() : null,
    isOutdated: !!done && done.resumeId !== p.resume?.documentId,
  };
}

export const mockAtsScores = {
  async generate(applicationIds: number[]): Promise<GenerateAtsScoresResponse> {
    await mockDelay();
    const result: GenerateAtsScoresResponse = { queued: 0, skipped: [], scores: [] };
    for (const id of applicationIds) {
      const p = profiles.find((x) => x.applicationId === id);
      if (!p) throw new ApiError(404, 'One or more candidates were not found.');
      visibleRequisition(p.requisitionId);
      const open = scoreOf(p);
      const reason =
        open && (open.status === 'Pending' || open.status === 'Processing') ? 'A score is already being generated.'
        : !p.resume ? 'Upload a resume first.'
        : !mockJdSkills(p.requisitionId) ? 'Add a JD to the requisition first.'
        : null;
      if (reason) {
        result.skipped.push({ applicationId: id, candidateName: p.fullName, reason });
        continue;
      }
      requests.push({ applicationId: id, requestedAt: Date.now(), resumeId: p.resume!.documentId, failed: /bad/i.test(p.resume!.fileName) });
      result.queued++;
    }
    result.scores = applicationIds
      .map((id) => profiles.find((x) => x.applicationId === id))
      .map((p) => (p ? scoreOf(p) : null))
      .filter((s): s is AtsScore => !!s);
    return result;
  },
};
