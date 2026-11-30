const DISK_TABLE_SIZE = 128;
const DISK_REACH_SIGMAS = 4;
const QUADRATURE_REACH_SIGMAS = 5;
const GAUSS_NODES: readonly number[] = [0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363];
const GAUSS_WEIGHTS: readonly number[] = [
  0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763,
];
const INV_SQRT_2PI = 0.3989422804014327;
const ERF_P = 0.3275911;
const ERF_A: readonly number[] = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429];

let bakedTable: Float32Array | null = null;

function blurredDiskTable(): Float32Array {
  bakedTable ??= bakeTable();
  return bakedTable;
}

function blurredDisk(distance: number, radius: number, sigma: number): number {
  if (radius <= 0) return 0;
  if (sigma <= 0) return distance < radius ? 1 : 0;
  const reach = Math.asin(Math.min(1, (QUADRATURE_REACH_SIGMAS * sigma) / radius));
  let sum = 0;
  GAUSS_NODES.forEach((node, index) => {
    for (const side of [-1, 1]) {
      const angle = 0.5 * reach * (1 + side * node);
      const half = radius * Math.cos(angle);
      const across = (radius * Math.sin(angle)) / sigma;
      const span = normalCdf((half - distance) / sigma) - normalCdf((-half - distance) / sigma);
      sum += GAUSS_WEIGHTS[index] * (INV_SQRT_2PI / sigma) * Math.exp(-0.5 * across * across) * span * half;
    }
  });
  return Math.min(1, Math.max(0, sum * reach));
}

function bakeTable(): Float32Array {
  const table = new Float32Array(DISK_TABLE_SIZE * DISK_TABLE_SIZE);
  for (let row = 0; row < DISK_TABLE_SIZE; row++) {
    const sigma = row / (DISK_TABLE_SIZE - 1);
    const radius = 1 - sigma;
    for (let column = 0; column < DISK_TABLE_SIZE; column++) {
      const edge = DISK_REACH_SIGMAS * ((2 * column) / (DISK_TABLE_SIZE - 1) - 1);
      table[row * DISK_TABLE_SIZE + column] =
        sigma === 0 ? normalCdf(-edge) : blurredDisk(Math.abs(radius + edge * sigma), radius, sigma);
    }
  }
  return table;
}

function normalCdf(z: number): number {
  return 0.5 + 0.5 * erf(z * Math.SQRT1_2);
}

function erf(x: number): number {
  const magnitude = Math.abs(x);
  const t = 1 / (1 + ERF_P * magnitude);
  const series = ERF_A.reduceRight((sum, coefficient) => sum * t + coefficient, 0) * t;
  return Math.sign(x) * (1 - series * Math.exp(-magnitude * magnitude));
}

export { blurredDisk, blurredDiskTable, DISK_REACH_SIGMAS, DISK_TABLE_SIZE };
