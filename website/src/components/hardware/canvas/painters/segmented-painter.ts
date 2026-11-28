import type { LightField } from '../light-model';
import type { PaintOp, Shape } from '../paint-ops';
import { fill, solid } from './paint-helpers';
import { recessEdges, recessLook, type Recess } from './recess-painter';

type SegmentedOps = { readonly under: readonly PaintOp[]; readonly over: readonly PaintOp[] };

function paintSegmented(box: Shape, light: LightField, recess: Recess): SegmentedOps {
  const [main] = light.terms;
  return {
    under: [{ kind: 'body', layers: [fill(box, solid(recessLook(main, light, recess).nearFloor))], clip: null }],
    over: [
      {
        kind: 'shadow',
        shape: box,
        layers: light.terms.flatMap((term) => recessEdges(term, light, recess, 0)),
        clipOut: true,
        clip: null,
      },
    ],
  };
}

export { paintSegmented };
export type { SegmentedOps };
