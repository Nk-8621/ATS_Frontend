import { formatDate } from './dates';

/** The notice period option that asks for the last working day (HR, 23 Dec). */
export const IN_NOTICE = 'In notice period';
/** The last working day may be at most this many days ahead (same as the API). */
export const LAST_WORKING_DAY_MAX_DAYS = 180;

/** "In notice period · last day 15 Jan 2027", or the notice period as it is (null when not known). */
export function noticeLabel(notice: string | null | undefined, lastWorkingDay?: string | null): string | null {
  if (!notice) return null;
  return notice === IN_NOTICE && lastWorkingDay ? `${notice} · last day ${formatDate(lastWorkingDay)}` : notice;
}

/** Short form for one-line candidate summaries: "30 days notice" / "last day 15 Jan 2027". */
export function noticeShort(notice: string | null | undefined, lastWorkingDay?: string | null): string | null {
  if (!notice) return null;
  if (notice === IN_NOTICE) return lastWorkingDay ? `last day ${formatDate(lastWorkingDay)}` : 'in notice period';
  return `${notice} notice`;
}
