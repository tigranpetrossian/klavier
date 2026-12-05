import fc from 'fast-check';
import { expect, test } from 'vitest';
import { changedArea, type PackedFrame } from './frame-diff';
import type { CssBox } from './kit-tokens';
import type { PackedOp } from './paint-ops';

const GRID = 12;
const MAX_POOL = 4;
const MAX_OPS = 8;
const MAX_SPLICE = 4;
const LIGHTS = [0.25, 0.5, 1];

type Point = readonly [x: number, y: number];

const bounds = fc.record({
  x: fc.integer({ min: 0, max: GRID - 1 }),
  y: fc.integer({ min: 0, max: GRID - 1 }),
  width: fc.integer({ min: 0, max: GRID }),
  height: fc.integer({ min: 0, max: GRID }),
});

const op = fc.record({
  data: fc
    .array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 })
    .map((values) => Float32Array.from(values)),
  bounds,
});

const opLists = fc.array(op, { minLength: 1, maxLength: MAX_POOL }).chain((pool) => {
  const pooled = fc.constantFrom(...pool);
  const previous = fc.array(pooled, { maxLength: MAX_OPS });
  const spliced = previous.chain((ops) =>
    fc
      .record({
        start: fc.nat({ max: ops.length }),
        removed: fc.nat({ max: MAX_SPLICE }),
        inserted: fc.array(pooled, { maxLength: MAX_SPLICE }),
      })
      .map(({ start, removed, inserted }) => ({ previous: ops, next: ops.toSpliced(start, removed, ...inserted) }))
  );
  const replacedInPlace = previous.chain((ops) =>
    fc.tuple(...ops.map((kept) => fc.option(pooled, { nil: kept }))).map((next) => ({ previous: ops, next }))
  );
  const unrelated = fc.record({ previous, next: previous });
  return fc.oneof(spliced, replacedInPlace, unrelated);
});

test('repaints everything for the first frame', () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: MAX_OPS }), (ops) => {
      expect(changedArea(null, frameOf(ops))).toBe('all');
    })
  );
});

test('repaints everything when the lights change', () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: MAX_OPS }), fc.integer({ min: 0, max: LIGHTS.length - 1 }), (ops, moved) => {
      const nextLights = LIGHTS.map((light, index) => (index === moved ? light + 1 : light));

      expect(changedArea(frameOf(ops), frameOf(copyOps(ops), nextLights))).toBe('all');
    })
  );
});

test('reports nothing to repaint between identical frames', () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: MAX_OPS }), (ops) => {
      expect(changedArea(frameOf(ops), frameOf(copyOps(ops)))).toBe('none');
    })
  );
});

test('covers every point where the ops painted on it differ', () => {
  fc.assert(
    fc.property(opLists, ({ previous, next }) => {
      const area = changedArea(frameOf(previous), frameOf(copyOps(next)));

      expect(area).not.toBe('all');
      expect(changedPoints(previous, next).filter((point) => !inside(area, point))).toEqual([]);
    })
  );
});

test('repaints only the bounds of the ops that changed', () => {
  const first = opAt(0, 0);
  const second = opAt(4, 0);
  const third = opAt(8, 0);
  const moved = opAt(4, 6);

  expect(changedArea(frameOf([first, second, third]), frameOf([first, moved, third]))).toEqual({
    x: 4,
    y: 0,
    width: 2,
    height: 8,
  });
  expect(changedArea(frameOf([first, third]), frameOf([first, second, third]))).toEqual(second.bounds);
  expect(changedArea(frameOf([first, second, third]), frameOf([first, third]))).toEqual(second.bounds);
});

function frameOf(ops: readonly PackedOp[], lights: readonly number[] = LIGHTS): PackedFrame {
  return { ops, lights: Float32Array.from(lights) };
}

function copyOps(ops: readonly PackedOp[]): PackedOp[] {
  return ops.map((original) => ({ data: Float32Array.from(original.data), bounds: { ...original.bounds } }));
}

function opAt(x: number, y: number): PackedOp {
  return { data: Float32Array.of(x, y), bounds: { x, y, width: 2, height: 2 } };
}

function changedPoints(previous: readonly PackedOp[], next: readonly PackedOp[]): Point[] {
  const points: Point[] = [];
  for (let x = 0.5; x < 2 * GRID; x++) {
    for (let y = 0.5; y < 2 * GRID; y++) {
      if (paintedAt(previous, [x, y]) !== paintedAt(next, [x, y])) points.push([x, y]);
    }
  }
  return points;
}

function paintedAt(ops: readonly PackedOp[], point: Point): string {
  return JSON.stringify(ops.filter((candidate) => contains(candidate.bounds, point)).map(identify));
}

function identify({ data, bounds }: PackedOp): string {
  return JSON.stringify([Array.from(data), bounds.x, bounds.y, bounds.width, bounds.height]);
}

function inside(area: CssBox | 'all' | 'none', point: Point): boolean {
  if (area === 'none') return false;
  if (area === 'all') return true;
  return contains(area, point);
}

function contains(box: CssBox, [x, y]: Point): boolean {
  return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
}
