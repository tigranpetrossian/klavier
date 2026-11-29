import fc from 'fast-check';
import { describe, expect, test, vi } from 'vitest';
import {
  animationDuration,
  animationProgress,
  sampleAnimation,
  timingFromAnimation,
  type Animation,
} from './animation.ts';

const REQUESTED_SAMPLES = 200;
const DENSE_SAMPLES = 20_000;
const VISIBLE_JUMP = 0.01;
const VISIBLE_PEAK_LOSS = 0.03;
const VISIBLE_DRIFT = 0.03;
const COMPARED_SAMPLES = 100;

const editorSpring = fc
  .tuple(between(1, 1000), between(1, 100), between(0.1, 10))
  .map(([stiffness, damping, mass]): Animation => ({ type: 'spring', stiffness, damping, mass, delay: 0 }));

const editorTime = fc
  .tuple(between(100, 2000), between(0, 1))
  .map(([duration, bounce]): Animation => ({ type: 'time', duration, bounce, delay: 0 }));

const editorAnimation = fc.oneof(editorSpring, editorTime);

describe('springs within the ranges of the editor', () => {
  test('arrive at the end without a visible jump', () => {
    fc.assert(
      fc.property(editorAnimation, (animation) => {
        const samples = sampleAnimation(animation, REQUESTED_SAMPLES);

        expect(samples[0]).toBe(0);
        expect(Math.abs(1 - samples[samples.length - 2])).toBeLessThan(VISIBLE_JUMP);
      })
    );
  });

  test('keep their highest peak however few samples are requested', () => {
    fc.assert(
      fc.property(editorAnimation, (animation) => {
        const peak = Math.max(...sampleAnimation(animation, DENSE_SAMPLES));

        expect(peak - Math.max(...sampleAnimation(animation, REQUESTED_SAMPLES))).toBeLessThan(VISIBLE_PEAK_LOSS);
      })
    );
  });

  test('keep their highest peak in the linear() curve', () => {
    fc.assert(
      fc.property(editorAnimation, (animation) => {
        const peak = Math.max(...sampleAnimation(animation, DENSE_SAMPLES));

        expect(peak - Math.max(...linearPoints(timingFromAnimation(animation).easing))).toBeLessThan(VISIBLE_PEAK_LOSS);
      })
    );
  });

  test('settle in a finite, positive time', () => {
    fc.assert(
      fc.property(editorAnimation, (animation) => {
        const duration = animationDuration(animation);

        expect(Number.isFinite(duration) && duration > 0).toBe(true);
      })
    );
  });
});

describe('springs written as linear() by another page', () => {
  test('read back as springs with the same motion', async () => {
    vi.resetModules();
    const { animationFromTiming } = await import('./animation.ts');

    fc.assert(
      fc.property(editorAnimation, (animation) => {
        const timing = timingFromAnimation(animation);
        const readBack = animationFromTiming(timing);

        expect(readBack).toMatchObject({ type: 'spring', mass: 1 });
        expect(largestDrift(animation, readBack, timing.duration)).toBeLessThan(VISIBLE_DRIFT);
      })
    );
  });
});

function largestDrift(animation: Animation, readBack: Animation | null, duration: number): number {
  if (readBack === null) return Infinity;
  const times = Array.from({ length: COMPARED_SAMPLES + 1 }, (_, step) => (step / COMPARED_SAMPLES) * duration);
  return Math.max(...times.map((ms) => Math.abs(animationProgress(animation, ms) - animationProgress(readBack, ms))));
}

function linearPoints(easing: string): number[] {
  return easing
    .replace(/^linear\(|\)$/g, '')
    .split(', ')
    .map(Number);
}

function between(min: number, max: number) {
  return fc.double({ min, max, noNaN: true });
}
