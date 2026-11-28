import type { GrainTile } from './paint-ops';

type GrainTexels = { readonly size: number; readonly values: Float32Array };

const TEXELS_PER_CSS_PX = 2;
const KERNEL_REACH_SIGMAS = 3;
const UNIFORM_VARIANCE = 1 / 12;
const UNIFORM_MEAN = 0.5;
const MAX_TILE_TEXELS = 4096;
const SINGLE_DENSITY_ROW_KERNEL: readonly number[] = [0.25, 0.5, 0.25];
const SINGLE_DENSITY_TONE_POWER = 0.85;
const SINGLE_DENSITY_GAIN = 1.042;

function bakeGrainTile(tile: GrainTile, texelsPerPx = TEXELS_PER_CSS_PX): GrainTexels {
  const size = Math.min(MAX_TILE_TEXELS, Math.max(1, Math.round(tile.size * texelsPerPx)));
  const noise = hashNoise(size, tile.seed);
  const across = gaussianKernel(tile.softness * texelsPerPx);
  const down = gaussianKernel(tile.softness * tile.stretch * texelsPerPx);
  const blurred = blurColumns(blurRows(noise, size, across), size, down);
  const scale = 1 / Math.sqrt(UNIFORM_VARIANCE * sumOfSquares(across) * sumOfSquares(down));
  for (let index = 0; index < blurred.length; index++) blurred[index] = (blurred[index] - UNIFORM_MEAN) * scale;
  return { size, values: blurred };
}

function downscaleGrainTile(texels: GrainTexels): GrainTexels {
  const size = Math.max(1, Math.floor(texels.size / 2));
  const reach = (SINGLE_DENSITY_ROW_KERNEL.length - 1) / 2;
  const values = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let tap = 0; tap < SINGLE_DENSITY_ROW_KERNEL.length; tap++) {
        const row = wrap(y * 2 + tap - reach, texels.size);
        sum += SINGLE_DENSITY_ROW_KERNEL[tap] * texels.values[row * texels.size + x * 2];
      }
      values[y * size + x] = Math.sign(sum) * Math.abs(sum) ** SINGLE_DENSITY_TONE_POWER * SINGLE_DENSITY_GAIN;
    }
  }
  return { size, values };
}

function hashNoise(size: number, seed: number): Float32Array {
  const values = new Float32Array(size * size);
  const seedHash = mixBits(Math.trunc(seed) >>> 0);
  for (let y = 0; y < size; y++) {
    const rowHash = mixBits((y + seedHash) >>> 0);
    for (let x = 0; x < size; x++) values[y * size + x] = mixBits((x + rowHash) >>> 0) / 2 ** 32;
  }
  return values;
}

function mixBits(input: number): number {
  let value = input;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return value >>> 0;
}

function gaussianKernel(sigma: number): Float32Array {
  if (sigma <= 0) return Float32Array.of(1);
  const reach = Math.ceil(sigma * KERNEL_REACH_SIGMAS);
  const weights = Float32Array.from({ length: reach * 2 + 1 }, (_, index) =>
    Math.exp(-((index - reach) ** 2) / (2 * sigma * sigma))
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => weight / total);
}

function blurRows(values: Float32Array, size: number, kernel: Float32Array): Float32Array {
  const reach = (kernel.length - 1) / 2;
  const result = new Float32Array(values.length);
  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let tap = 0; tap < kernel.length; tap++) sum += kernel[tap] * values[row + wrap(x + tap - reach, size)];
      result[row + x] = sum;
    }
  }
  return result;
}

function blurColumns(values: Float32Array, size: number, kernel: Float32Array): Float32Array {
  const reach = (kernel.length - 1) / 2;
  const result = new Float32Array(values.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let tap = 0; tap < kernel.length; tap++) sum += kernel[tap] * values[wrap(y + tap - reach, size) * size + x];
      result[y * size + x] = sum;
    }
  }
  return result;
}

function sumOfSquares(kernel: Float32Array): number {
  return kernel.reduce((sum, weight) => sum + weight * weight, 0);
}

function wrap(index: number, size: number): number {
  return ((index % size) + size) % size;
}

export { bakeGrainTile, downscaleGrainTile, TEXELS_PER_CSS_PX };
export type { GrainTexels };
