import { describe, expect, it } from 'vitest';
import { atsBand } from './AtsScoreCell';

describe('atsBand', () => {
  it('75 and above is a strong match', () => {
    expect(atsBand(75)).toBe('good');
    expect(atsBand(100)).toBe('good');
  });
  it('50 to 74 is a partial match', () => {
    expect(atsBand(50)).toBe('mid');
    expect(atsBand(74.9)).toBe('mid');
  });
  it('under 50 is a weak match', () => {
    expect(atsBand(49.9)).toBe('low');
    expect(atsBand(0)).toBe('low');
  });
});
