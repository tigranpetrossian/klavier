import type { CssBox } from './kit-tokens';
import type { GrainTile, PackedOp } from './paint-ops';

type FrameArea = CssBox | 'all' | 'none';

type PackedFrame = { readonly ops: readonly PackedOp[]; readonly lights: Float32Array };

function changedArea(previous: PackedFrame | null, next: PackedFrame): FrameArea {
  if (previous === null || !sameData(previous.lights, next.lights)) return 'all';
  const before = previous.ops;
  const after = next.ops;
  const touched = before.length === after.length ? changedInPlace(before, after) : changedBetween(before, after);
  return touched.length === 0 ? 'none' : touched.reduce(unionBox);
}

function snapToDeviceGrid(area: CssBox, scale: number): CssBox {
  const left = Math.floor(area.x * scale);
  const top = Math.floor(area.y * scale);
  const right = Math.ceil((area.x + area.width) * scale);
  const bottom = Math.ceil((area.y + area.height) * scale);
  return { x: left / scale, y: top / scale, width: (right - left) / scale, height: (bottom - top) / scale };
}

function changedInPlace(previous: readonly PackedOp[], next: readonly PackedOp[]): CssBox[] {
  return next.flatMap((op, index) => {
    const before = previous[index];
    return sameOp(before, op) ? [] : [before.bounds, op.bounds];
  });
}

function changedBetween(previous: readonly PackedOp[], next: readonly PackedOp[]): CssBox[] {
  const shorter = Math.min(previous.length, next.length);
  let head = 0;
  while (head < shorter && sameOp(previous[head], next[head])) head++;
  let tail = 0;
  while (tail < shorter - head && sameOp(previous[previous.length - 1 - tail], next[next.length - 1 - tail])) tail++;
  const removed = previous.slice(head, previous.length - tail);
  const added = next.slice(head, next.length - tail);
  return [...removed, ...added].map((op) => op.bounds);
}

function sameOp(first: PackedOp, second: PackedOp): boolean {
  return sameBox(first.bounds, second.bounds) && sameTile(first.tile, second.tile) && sameData(first.data, second.data);
}

function sameData(first: Float32Array, second: Float32Array): boolean {
  if (first.length !== second.length) return false;
  for (let index = 0; index < first.length; index++) {
    if (!Object.is(first[index], second[index])) return false;
  }
  return true;
}

function sameBox(first: CssBox, second: CssBox): boolean {
  return first.x === second.x && first.y === second.y && first.width === second.width && first.height === second.height;
}

function sameTile(first: GrainTile | null, second: GrainTile | null): boolean {
  if (first === null || second === null) return first === second;
  return (
    first.seed === second.seed &&
    first.softness === second.softness &&
    first.stretch === second.stretch &&
    first.size === second.size
  );
}

function unionBox(first: CssBox, second: CssBox): CssBox {
  const x = Math.min(first.x, second.x);
  const y = Math.min(first.y, second.y);
  return {
    x,
    y,
    width: Math.max(first.x + first.width, second.x + second.width) - x,
    height: Math.max(first.y + first.height, second.y + second.height) - y,
  };
}

export { changedArea, snapToDeviceGrid };
export type { FrameArea, PackedFrame };
