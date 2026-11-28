import { describe, expect, it } from 'vitest';
import { bakeGrainTile, downscaleGrainTile } from './grain-tile';

const TILE = { seed: 1, softness: 0.35, stretch: 1.14, size: 128 };

describe('bakeGrainTile', () => {
  const { size, values } = bakeGrainTile(TILE);

  it('normalizes the field to zero mean and unit spread', () => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    expect(size).toBe(256);
    expect(mean).toBeCloseTo(0, 1);
    expect(Math.sqrt(variance)).toBeGreaterThan(0.96);
    expect(Math.sqrt(variance)).toBeLessThan(1.04);
  });

  it('correlates neighbours like the texture it replaces, more along y', () => {
    const across = correlation(values, size, 1, 0);
    const down = correlation(values, size, 0, 1);
    expect(across).toBeGreaterThan(0.5);
    expect(across).toBeLessThan(0.62);
    expect(down).toBeGreaterThan(0.6);
    expect(down).toBeLessThan(0.72);
  });

  it('tiles without a seam', () => {
    const interior = correlation(values, size, 1, 0);
    let sum = 0;
    for (let y = 0; y < size; y++) sum += values[y * size + size - 1] * values[y * size];
    expect(sum / size).toBeCloseTo(interior, 0);
  });

  it('repeats for a seed and changes with it', () => {
    expect(bakeGrainTile(TILE).values).toEqual(values);
    expect(bakeGrainTile({ ...TILE, seed: 2 }).values).not.toEqual(values);
  });
});

describe('downscaleGrainTile', () => {
  const { size, values } = downscaleGrainTile(bakeGrainTile(TILE));

  it('halves the tile and keeps the spread the texture shows at one device pixel per CSS pixel', () => {
    const variance = values.reduce((sum, value) => sum + value * value, 0) / values.length;
    expect(size).toBe(128);
    expect(Math.sqrt(variance)).toBeGreaterThan(0.84);
    expect(Math.sqrt(variance)).toBeLessThan(0.91);
  });

  it('decorrelates x and keeps y correlated like the downscaled texture', () => {
    expect(correlation(values, size, 1, 0)).toBeLessThan(0.18);
    expect(correlation(values, size, 0, 1)).toBeGreaterThan(0.37);
    expect(correlation(values, size, 0, 1)).toBeLessThan(0.48);
  });
});

function correlation(values: Float32Array, size: number, dx: number, dy: number): number {
  let sum = 0;
  let squares = 0;
  for (let y = 0; y < size - dy; y++) {
    for (let x = 0; x < size - dx; x++) {
      const here = values[y * size + x];
      sum += here * values[(y + dy) * size + x + dx];
      squares += here * here;
    }
  }
  return sum / squares;
}
