import { describe, expect, it } from 'vitest';
import { isBackwardStage } from './stageRules';

const stages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((stageId) => ({ stageId })); // Shortlisted … Joined, Rejected

describe('forward-only stages', () => {
  it('forward moves and skips are fine', () => {
    expect(isBackwardStage(stages, 1, 4)).toBe(false);
    expect(isBackwardStage(stages, 6, 7)).toBe(false);
    expect(isBackwardStage(stages, 8, 10)).toBe(false); // to Rejected
    expect(isBackwardStage(stages, null, 3)).toBe(false); // not in the pipeline yet
  });
  it('earlier stages and leaving Rejected are back moves', () => {
    expect(isBackwardStage(stages, 6, 5)).toBe(true);
    expect(isBackwardStage(stages, 9, 1)).toBe(true);
    expect(isBackwardStage(stages, 10, 4)).toBe(true);
  });
});
