import { describe, expect, it } from 'vitest';
import { hireTypeText, statusChangeWarning } from './requisitionStatus';

const req = { reqCode: 'REQ-145', title: 'Senior .NET Backend Developer', profiles: 5, inInterview: 2, offers: 1 };

describe('statusChangeWarning', () => {
  it('warns before closing, with the candidates in interviews and offers', () => {
    const text = statusChangeWarning(req, 'Closed')!;
    expect(text).toContain('Close REQ-145');
    expect(text).toContain('2 candidates are in interviews and 1 candidate is at Selected / Offered / Joined.');
    expect(text).toContain('no new interviews');
  });
  it('warns before putting on hold', () => {
    expect(statusChangeWarning({ ...req, inInterview: 0, offers: 0 }, 'On hold')).toContain('5 candidates are on this requisition.');
  });
  it('asks nothing when reopening', () => {
    expect(statusChangeWarning(req, 'Open')).toBeNull();
  });
});

describe('hireTypeText', () => {
  it('lets "internal hiring" and "client hire" be found', () => {
    expect(hireTypeText('Internal').toLowerCase()).toContain('internal hiring');
    expect(hireTypeText('Client').toLowerCase()).toContain('client hire');
    expect(hireTypeText('Client').toLowerCase()).not.toContain('in-house');
  });
});
