import { describe, expect, it } from 'vitest';
import { IN_NOTICE, noticeLabel, noticeShort } from './notice';

describe('notice period labels', () => {
  it('adds the last working day for candidates in their notice period', () => {
    expect(noticeLabel(IN_NOTICE, '2027-01-15')).toBe('In notice period · last day 15 Jan 2027');
    expect(noticeLabel('30 days', '2027-01-15')).toBe('30 days');
    expect(noticeLabel(null)).toBeNull();
    expect(noticeShort(IN_NOTICE, '2027-01-15')).toBe('last day 15 Jan 2027');
    expect(noticeShort('30 days')).toBe('30 days notice');
  });
});
