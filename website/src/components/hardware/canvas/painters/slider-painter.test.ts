import { describe, expect, it } from 'vitest';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG } from '../light-rig';
import { SLIDER_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintStrips } from './slider-painter';

const CONTAINER: Shape = { x: 10, y: 10, width: 2, height: 172, radii: [0, 0, 0, 0], rotation: 0 };

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintStrips', () => {
  it('fills up to the cap centre and meters from the bottom, clipped to the slot', () => {
    const ops = paintStrips(
      CONTAINER,
      { orientation: 'vertical', turn: 0.5, fill: true, meter: 0.25 },
      40,
      field(),
      SLIDER_MATERIAL
    );
    const bodies = ops.flatMap((op) => (op.kind === 'body' ? [op] : []));
    const heights = bodies.map((op) => op.layers[0]?.area.height);
    expect(heights).toEqual([0.5 * (172 - 40 + 4) + 20 - 2, 43]);
    expect(bodies[0]?.clip?.width).toBe(6);
  });

  it('paints nothing for an empty meter', () => {
    const ops = paintStrips(
      CONTAINER,
      { orientation: 'vertical', turn: 0, fill: false, meter: 0 },
      40,
      field(),
      SLIDER_MATERIAL
    );
    expect(ops).toEqual([]);
  });
});

function field(): LightField {
  const resolved = lightField(LIGHT_RIG, stageOf(PANEL));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
