/** Date helpers for "yyyy-MM-dd" business dates from the API (no time, no time zone). */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(value: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** "2026-12-07" → "07 Dec 2026". Anything else is returned unchanged. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '–';
  const p = parts(value);
  return p ? `${String(p[2]).padStart(2, '0')} ${MONTHS[p[1] - 1]} ${p[0]}` : value;
}

/** Whole days from start to end ("2026-12-01" → "2026-12-07" = 6). */
export function daysBetween(start: string, end: string): number {
  const a = parts(start);
  const b = parts(end);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86_400_000);
}

/** "07 Nov 2026 – 07 Dec 2026 (30 days)"; same day → "(same day)". */
export function formatDuration(start: string, end: string): string {
  const days = daysBetween(start, end);
  const length = days === 0 ? 'same day' : days === 1 ? '1 day' : `${days} days`;
  return `${formatDate(start)} – ${formatDate(end)} (${length})`;
}

/** Today's date as "yyyy-MM-dd" in the browser's local time (used by sample data mode). */
export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "2026-12-10T11:00:00" (India local) → "10 Dec 2026, 11:00". */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '–';
  const date = value.slice(0, 10);
  const time = value.slice(11, 16);
  return time ? `${formatDate(date)}, ${time}` : formatDate(date);
}

/** True if a "yyyy-MM-ddTHH:mm" time (India local, as in the date-time box) is still in the future. */
export function isFutureDateTime(value: string, now: Date = new Date()): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return false;
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return at.getTime() > now.getTime();
}

/** "2026-12-10T11:00:00" → "2026-12-10T11:00" for an <input type="datetime-local">. */
export function toDateTimeInput(value: string | null | undefined): string {
  return value ? value.slice(0, 16) : '';
}
