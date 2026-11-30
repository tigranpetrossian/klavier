import { describe, expect, it } from 'vitest';
import { changedArea, snapToDeviceGrid, type PackedFrame } from './frame-diff';
import type { CssBox } from './kit-tokens';
import type { GrainTile, PackedOp } from './paint-ops';

const TILE: GrainTile = { seed: 1, softness: 0.35, stretch: 1.14, size: 128 };
const LIGHTS = [0, 0, 8, 1];

describe('changedArea', () => {
  it('finds nothing to redraw when every op packs to the same values', () => {
    expect(changedArea(packed(frame()), packed(frame()))).toBe('none');
  });

  it('redraws everything when the lights change, even if no op does', () => {
    expect(changedArea(packed(frame()), packed(frame(), [0, 0, 9, 1]))).toBe('all');
  });

  it('redraws the old and new bounds of the one op that moved', () => {
    const next = frame();
    next[1] = op({ x: 30, y: 12, width: 5, height: 5 }, [2, 0.6]);
    expect(changedArea(packed(frame()), packed(next))).toEqual({ x: 20, y: 10, width: 15, height: 7 });
  });

  it('redraws the bounds of an op whose packed data changed in place', () => {
    const next = frame();
    next[2] = op({ x: 100, y: 0, width: 10, height: 10 }, [3, 0.25]);
    expect(changedArea(packed(frame()), packed(next))).toEqual({ x: 100, y: 0, width: 10, height: 10 });
  });

  it('redraws the bounds of an op whose grain tile changed', () => {
    const next = frame();
    next[2] = op({ x: 100, y: 0, width: 10, height: 10 }, [3, 0.5], { ...TILE, seed: 2 });
    expect(changedArea(packed(frame()), packed(next))).toEqual({ x: 100, y: 0, width: 10, height: 10 });
  });

  it('redraws everything when nothing was drawn yet', () => {
    expect(changedArea(null, packed(frame()))).toBe('all');
  });

  it('redraws only the bounds of an op that was removed', () => {
    expect(changedArea(packed(frame()), packed(frame().slice(1)))).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(changedArea(packed(frame()), packed(frame().slice(0, 2)))).toEqual({ x: 100, y: 0, width: 10, height: 10 });
  });

  it('redraws only the bounds of an op inserted between unchanged ops', () => {
    const next = frame();
    next.splice(2, 0, op({ x: 60, y: 40, width: 8, height: 4 }, [4, 1]));
    expect(changedArea(packed(frame()), packed(next))).toEqual({ x: 60, y: 40, width: 8, height: 4 });
  });

  it('redraws the span between the first and last differing ops when the count changes', () => {
    const next = frame();
    next[1] = op({ x: 30, y: 12, width: 5, height: 5 }, [2, 0.6]);
    next.push(op({ x: 150, y: 50, width: 4, height: 4 }, [5, 1]));
    expect(changedArea(packed(frame()), packed(next))).toEqual({ x: 20, y: 0, width: 134, height: 54 });
  });
});

describe('snapToDeviceGrid', () => {
  it('grows a fractional box out to whole device pixels at DPR 2', () => {
    expect(snapToDeviceGrid({ x: 10.3, y: 4.6, width: 5.1, height: 0.2 }, 2)).toEqual({
      x: 10,
      y: 4.5,
      width: 5.5,
      height: 0.5,
    });
  });

  it('lands on the device pixels the box touches at a fractional DPR', () => {
    const scale = 1.1;
    const snapped = snapToDeviceGrid({ x: 3.3, y: 7.05, width: 2.2, height: 0.9 }, scale);
    const edges = [snapped.x, snapped.y, snapped.x + snapped.width, snapped.y + snapped.height];
    const pixels = edges.map((edge) => edge * scale);
    expect(pixels.map((pixel) => Math.round(pixel))).toEqual([3, 7, 7, 9]);
    for (const pixel of pixels) expect(pixel).toBeCloseTo(Math.round(pixel), 9);
  });
});

function packed(ops: readonly PackedOp[], lights: readonly number[] = LIGHTS): PackedFrame {
  return { ops, lights: Float32Array.from(lights) };
}

function frame(): PackedOp[] {
  return [
    op({ x: 0, y: 0, width: 200, height: 100 }, [1, 0]),
    op({ x: 20, y: 10, width: 5, height: 5 }, [2, 0.5]),
    op({ x: 100, y: 0, width: 10, height: 10 }, [3, 0.5], TILE),
  ];
}

function op(bounds: CssBox, data: readonly number[], tile: GrainTile | null = null): PackedOp {
  return { data: Float32Array.from(data), bounds: { ...bounds }, tile: tile === null ? null : { ...tile } };
}
