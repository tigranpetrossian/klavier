import { describe, expect, it } from 'vitest';
import { isMoving, motionValue, retarget } from './part-motion';
import type { Animation } from '@/lib/tuner/animation';

const LINEAR: Animation = { type: 'easing', duration: 100, bezier: [0, 0, 1, 1], delay: 0 };

describe('part motion', () => {
  it('starts at rest on its first target', () => {
    const motion = retarget(undefined, 1, 0, LINEAR);
    expect(motionValue(motion, 0)).toBe(1);
    expect(isMoving(motion, 0)).toBe(false);
  });

  it('eases toward a new target and settles after the duration', () => {
    const motion = retarget(retarget(undefined, 0, 0, LINEAR), 1, 1000, LINEAR);
    expect(motionValue(motion, 1050)).toBeCloseTo(0.5, 2);
    expect(isMoving(motion, 1050)).toBe(true);
    expect(motionValue(motion, 1100)).toBe(1);
    expect(isMoving(motion, 1100)).toBe(false);
  });

  it('retargets from where it is mid-flight', () => {
    const halfway = retarget(retarget(undefined, 0, 0, LINEAR), 1, 0, LINEAR);
    const back = retarget(halfway, 0, 50, LINEAR);
    expect(motionValue(back, 50)).toBeCloseTo(0.5, 2);
  });
});
