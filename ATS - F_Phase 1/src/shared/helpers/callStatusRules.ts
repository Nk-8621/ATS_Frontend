/*
  Call status order and the moves a recruiter may make (ids as in dbo.CallStatuses; same rules as the API).
  Order: Not called → Not reachable → Call back → Connected → Interested / Not interested.
  Never back to Not called; once reached, never back to Not reachable; Interested and Not interested can swap.
  The HR Manager can correct any status.
*/

export const CALL_ORDER = [1, 3, 4, 2, 5, 6] as const;

const ALLOWED: Record<number, number[]> = {
  1: [3, 4, 2, 5, 6],
  3: [4, 2, 5, 6],
  4: [3, 2, 5, 6],
  2: [4, 5, 6],
  5: [6],
  6: [5],
};

export function canMoveCall(from: number, to: number, isHr: boolean): boolean {
  return from === to || isHr || (ALLOWED[from] ?? []).includes(to);
}

/** Tooltip for a call status option the user cannot pick, or undefined when it is allowed. */
export function callMoveBlockedReason(from: number, to: number, isHr: boolean): string | undefined {
  return canMoveCall(from, to, isHr) ? undefined : 'The call status moves forward only. Ask the HR Manager for a correction.';
}
