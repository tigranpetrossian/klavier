import type { Grain } from '../materials';
import type { GrainLayer, Shape } from '../paint-ops';

function grainLayer(area: Shape, grain: Grain): GrainLayer | null {
  if (grain.amount <= 0 && grain.speckle.amount <= 0) return null;
  return {
    kind: 'grain',
    area,
    tile: { seed: grain.seed, softness: grain.softness, stretch: grain.stretch, size: grain.size },
    origin: [area.x, area.y],
    amount: grain.amount,
    mean: grain.mean,
    contrast: grain.contrast,
    speckle: {
      amount: grain.speckle.amount,
      threshold: grain.speckle.threshold,
      scale: grain.speckle.scale,
      offset: grain.speckle.offset,
    },
  };
}

export { grainLayer };
