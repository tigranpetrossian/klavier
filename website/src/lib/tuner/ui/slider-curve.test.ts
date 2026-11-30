import { describe, expect, it } from 'vitest';
import { sliderTravel } from './slider-curve';

const LOG_RANGES = [
  [2, 90, 0.1],
  [2, 50, 0.1],
  [0.25, 4, 0.01],
];

describe('sliderTravel', () => {
  it('passes values straight through on a linear track', () => {
    const travel = sliderTravel('linear', -1, 1, 0.1);
    expect([travel.min, travel.max, travel.step, travel.toPosition(0.3), travel.toValue(0.3)]).toEqual([
      -1, 1, 0.1, 0.3, 0.3,
    ]);
  });

  it('gives each doubling the same length of a log track and lands on the ends', () => {
    const travel = sliderTravel('log', 1, 100, 0.1);
    expect([travel.toValue(0), travel.toValue(0.5), travel.toValue(1)]).toEqual([1, 10, 100]);
    expect(travel.toPosition(20) - travel.toPosition(10)).toBeCloseTo(travel.toPosition(4) - travel.toPosition(2), 12);
  });

  it('rounds log values to the step and keeps a value on the step where it was', () => {
    const travel = sliderTravel('log', 2, 90, 0.1);
    expect(travel.toValue(0.37)).toBe(8.2);
    for (const value of [2, 20, 40, 90]) expect(travel.toValue(travel.toPosition(value))).toBe(value);
  });

  it('moves a log value by at least one step on every nudge, even where the track is coarser than the step', () => {
    const travel = sliderTravel('log', 0.25, 4, 0.01);
    const climb = [0.25];
    for (let press = 0; press < 5; press++) climb.push(travel.nudge(climb[press], 1));
    expect(climb).toEqual([0.25, 0.26, 0.27, 0.28, 0.29, 0.3]);
    expect(travel.nudge(0.3, -1)).toBe(0.29);
  });

  it('returns every log value to where it was after a step up and a step down', () => {
    for (const [min, max, step] of LOG_RANGES) {
      const travel = sliderTravel('log', min, max, step);
      for (let index = 0; min + index * step < max; index++) {
        const value = Number((min + index * step).toFixed(2));
        for (const steps of [1, 10]) {
          const up = travel.nudge(value, steps);
          if (up < max) expect([value, steps, travel.nudge(up, -steps)]).toEqual([value, steps, value]);
        }
      }
    }
  });

  it('nudges a linear value by whole steps from its minimum, without float noise, and stops at the ends', () => {
    const travel = sliderTravel('linear', 0, 1, 0.07);
    expect([travel.nudge(0.14, 10), travel.nudge(0.98, 1), travel.nudge(0.03, -1)]).toEqual([0.84, 1, 0]);
    const offset = sliderTravel('linear', 0.05, 1, 0.1);
    expect([offset.nudge(0.05, 1), offset.nudge(0.15, -1)]).toEqual([0.15, 0.05]);
  });

  it('stays linear when a log track would start at or below zero', () => {
    const travel = sliderTravel('log', 0, 2, 0.01);
    expect([travel.min, travel.max, travel.toValue(1.5)]).toEqual([0, 2, 1.5]);
  });
});
