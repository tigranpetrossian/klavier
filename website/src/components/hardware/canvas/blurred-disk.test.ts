import { describe, expect, it } from 'vitest';
import { blurredDisk, blurredDiskTable, DISK_REACH_SIGMAS, DISK_TABLE_SIZE } from './blurred-disk';

const TABLE_TOLERANCE = 1e-3;

describe('blurredDisk', () => {
  it('matches the closed form at the center of the disk', () => {
    for (const [radius, sigma] of [
      [44, 0.25],
      [44, 28],
      [6, 13],
      [2, 400],
    ]) {
      expect(blurredDisk(0, radius, sigma)).toBeCloseTo(1 - Math.exp(-(radius ** 2) / (2 * sigma ** 2)), 4);
    }
  });

  it('reads a sharp edge as half covered', () => {
    expect(blurredDisk(300, 300, 0.25)).toBeCloseTo(0.5, 3);
  });

  it('fades out monotonically away from the disk', () => {
    const fade = [0, 20, 40, 60, 80, 120].map((distance) => blurredDisk(distance, 44, 28));
    for (let index = 1; index < fade.length; index++) expect(fade[index]).toBeLessThan(fade[index - 1]);
  });
});

describe('blurredDiskTable', () => {
  it('reproduces the blurred disk through bilinear lookup', () => {
    const table = blurredDiskTable();
    for (const radius of [2, 6, 22, 46, 300]) {
      for (const sigma of [0.25, 1, 5, 28, 100, 426]) {
        for (const distance of [0, 0.5, 0.9, 1, 1.1, 1.5].map((share) => share * (radius + 2 * sigma))) {
          expect(Math.abs(lookup(table, distance, radius, sigma) - blurredDisk(distance, radius, sigma))).toBeLessThan(
            TABLE_TOLERANCE
          );
        }
      }
    }
  });
});

function lookup(table: Float32Array, distance: number, radius: number, sigma: number): number {
  const edge = (distance - radius) / sigma;
  if (edge >= DISK_REACH_SIGMAS) return 0;
  if (edge <= -DISK_REACH_SIGMAS) return 1;
  const column = (0.5 + (0.5 * edge) / DISK_REACH_SIGMAS) * (DISK_TABLE_SIZE - 1);
  const row = (sigma / (sigma + radius)) * (DISK_TABLE_SIZE - 1);
  const left = Math.min(DISK_TABLE_SIZE - 2, Math.floor(column));
  const top = Math.min(DISK_TABLE_SIZE - 2, Math.floor(row));
  const across = column - left;
  const down = row - top;
  const at = (x: number, y: number) => table[y * DISK_TABLE_SIZE + x];
  const upper = at(left, top) * (1 - across) + at(left + 1, top) * across;
  const lower = at(left, top + 1) * (1 - across) + at(left + 1, top + 1) * across;
  return upper * (1 - down) + lower * down;
}
