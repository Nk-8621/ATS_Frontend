import { describe, expect, it } from 'vitest';
import { daysBetween, formatDate, formatDateTime, formatDuration, toDateTimeInput, isFutureDateTime } from './dates';

describe('dates', () => {
  it('formats a business date', () => {
    expect(formatDate('2026-12-07')).toBe('07 Dec 2026');
    expect(formatDate(null)).toBe('–');
  });

  it('counts days across months', () => {
    expect(daysBetween('2026-11-07', '2026-12-07')).toBe(30);
    expect(daysBetween('2026-12-07', '2026-12-07')).toBe(0);
  });

  it('describes a duration', () => {
    expect(formatDuration('2026-11-07', '2026-12-07')).toBe('07 Nov 2026 – 07 Dec 2026 (30 days)');
    expect(formatDuration('2026-12-06', '2026-12-07')).toBe('06 Dec 2026 – 07 Dec 2026 (1 day)');
    expect(formatDuration('2026-12-07', '2026-12-07')).toBe('07 Dec 2026 – 07 Dec 2026 (same day)');
  });

  it('formats an interview date-time', () => {
    expect(formatDateTime('2026-12-10T11:00:00')).toBe('10 Dec 2026, 11:00');
    expect(toDateTimeInput('2026-12-10T11:00:00')).toBe('2026-12-10T11:00');
    expect(formatDateTime(null)).toBe('–');
  });
});

describe('isFutureDateTime', () => {
  const now = new Date(2026, 11, 11, 10, 30); // 11 Dec 2026, 10:30
  it('compares to the minute', () => {
    expect(isFutureDateTime('2026-12-21T11:00', now)).toBe(true);
    expect(isFutureDateTime('2026-12-11T10:31', now)).toBe(true);
    expect(isFutureDateTime('2026-12-11T10:30', now)).toBe(false);
    expect(isFutureDateTime('2026-11-26T11:00', now)).toBe(false);
  });
  it('treats an empty or bad value as not future', () => {
    expect(isFutureDateTime('', now)).toBe(false);
    expect(isFutureDateTime('soon', now)).toBe(false);
  });
});
