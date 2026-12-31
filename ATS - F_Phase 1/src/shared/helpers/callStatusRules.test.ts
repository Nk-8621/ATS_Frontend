import { describe, expect, it } from 'vitest';
import { canMoveCall } from './callStatusRules';

describe('canMoveCall', () => {
  it('never goes back to Not called for a recruiter', () => {
    for (const from of [2, 3, 4, 5, 6]) expect(canMoveCall(from, 1, false)).toBe(false);
  });
  it('allows retries between Not reachable and Call back, and moving forward', () => {
    expect(canMoveCall(3, 4, false)).toBe(true);
    expect(canMoveCall(4, 3, false)).toBe(true);
    expect(canMoveCall(3, 2, false)).toBe(true);
    expect(canMoveCall(1, 5, false)).toBe(true);
  });
  it('does not go back to Not reachable once connected', () => {
    expect(canMoveCall(2, 3, false)).toBe(false);
    expect(canMoveCall(5, 3, false)).toBe(false);
    expect(canMoveCall(2, 4, false)).toBe(true);
  });
  it('lets Interested and Not interested swap only with each other', () => {
    expect(canMoveCall(5, 6, false)).toBe(true);
    expect(canMoveCall(6, 5, false)).toBe(true);
    expect(canMoveCall(5, 2, false)).toBe(false);
    expect(canMoveCall(6, 4, false)).toBe(false);
  });
  it('lets the HR Manager correct any status', () => {
    expect(canMoveCall(5, 1, true)).toBe(true);
  });
});
