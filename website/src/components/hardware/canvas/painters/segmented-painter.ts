import type { LightField } from '../light-model';
import type { PaintOp, Shape } from '../paint-ops';
import { fill, lightsOn, solid } from './paint-helpers';
import { recessEdges, recessLook, type Recess } from './recess-painter';

type SegmentedOps = { readonly under: readonly PaintOp[]; readonly over: readonly PaintOp[] };

function paintSegmented(box: Shape, light: LightField, recess: Recess): SegmentedOps {
  const lights = lightsOn(light, box);
  const [key] = lights;
  return {
    under: [
      { kind: 'body', layers: [fill(box, solid(recessLook(key, light, recess).nearFloor))], clip: null, covered: null },
    ],
    over: [
      {
        kind: 'shadow',
        shape: box,
        layers: lights.flatMap((term) => recessEdges(term, light, recess, 0)),
        clipOut: true,
        clip: null,
        covered: null,
      },
    ],
  };
}

export { paintSegmented };
export type { SegmentedOps };
