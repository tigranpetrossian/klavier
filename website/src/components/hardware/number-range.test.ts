import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { normalize, snapToStep } from './number-range';

const VALUE_LIMIT = 1e6;
const MAX_STEP_DECIMALS = 6;
const MAX_STEP_UNITS = 1000;
const MAX_GRID_STEPS = 1000;
const TENTHS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

const finite = fc.double({ min: -VALUE_LIMIT, max: VALUE_LIMIT, noNaN: true });

const range = fc.tuple(finite, finite).map(([first, second]) => ({
  min: Math.min(first, second),
  max: Math.max(first, second),
}));

const decimalGrid = fc
  .integer({ min: 0, max: MAX_STEP_DECIMALS })
  .chain((decimals) =>
    fc.record({
      unit: fc.constant(10 ** decimals),
      stepUnits: fc.integer({ min: 1, max: MAX_STEP_UNITS }).filter((units) => decimals === 0 || units % 10 !== 0),
      minUnits: fc.integer({ min: -VALUE_LIMIT, max: VALUE_LIMIT }),
      count: fc.integer({ min: 0, max: MAX_GRID_STEPS }),
    })
  )
  .map(({ unit, stepUnits, minUnits, count }) => ({
    unit,
    stepUnits,
    minUnits,
    min: minUnits / unit,
    max: (minUnits + count * stepUnits) / unit,
    step: stepUnits / unit,
  }));

const valueOnGrid = decimalGrid.chain((grid) =>
  fc
    .double({ min: grid.min - 2 * grid.step, max: grid.max + 2 * grid.step, noNaN: true })
    .map((value) => ({ ...grid, value }))
);

describe('snapToStep', () => {
  test('returns a value within [min, max]', () => {
    fc.assert(
      fc.property(finite, range, fc.double({ min: 0, max: VALUE_LIMIT, noNaN: true }), (value, { min, max }, step) => {
        const snapped = snapToStep(value, min, max, step);

        expect(snapped).toBeGreaterThanOrEqual(min);
        expect(snapped).toBeLessThanOrEqual(max);
      })
    );
  });

  test('returns an exact decimal on the step grid that starts at min', () => {
    fc.assert(
      fc.property(valueOnGrid, ({ value, min, max, step, unit, stepUnits, minUnits }) => {
        const snapped = snapToStep(value, min, max, step);
        const units = Math.round(snapped * unit);

        expect(snapped).toBe(units / unit);
        expect(Math.abs((units - minUnits) % stepUnits)).toBe(0);
      })
    );
  });

  test('leaves a snapped value unchanged', () => {
    fc.assert(
      fc.property(valueOnGrid, ({ value, min, max, step }) => {
        const snapped = snapToStep(value, min, max, step);

        expect(snapToStep(snapped, min, max, step)).toBe(snapped);
      })
    );
  });

  test('lands 0.1 steps on the written decimals', () => {
    expect(snapToStep(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (value) => {
        expect(TENTHS).toContain(snapToStep(value, 0, 1, 0.1));
      })
    );
  });
});

describe('normalize', () => {
  test('stays within [0, 1]', () => {
    fc.assert(
      fc.property(finite, finite, finite, (value, min, max) => {
        const turn = normalize(value, min, max);

        expect(turn).toBeGreaterThanOrEqual(0);
        expect(turn).toBeLessThanOrEqual(1);
      })
    );
  });

  test('maps min to 0 and max to 1', () => {
    fc.assert(
      fc.property(
        range.filter(({ min, max }) => min < max),
        ({ min, max }) => {
          expect(normalize(min, min, max)).toBe(0);
          expect(normalize(max, min, max)).toBe(1);
        }
      )
    );
  });

  test('returns 0 for an empty range', () => {
    fc.assert(
      fc.property(finite, finite, (value, bound) => {
        expect(normalize(value, bound, bound)).toBe(0);
      })
    );
  });
});
