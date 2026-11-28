import { describe, expect, it } from 'vitest';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, resolveRig, type LightRigSettings } from '../light-rig';
import { SURFACE_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintSurface } from './surface-painter';

const BOX: Shape = { x: 36, y: 36, width: 1368, height: 600, radii: [28, 28, 28, 28], rotation: 0 };

describe('paintSurface', () => {
  it('casts the slab edge and drops away from the light', () => {
    const [shadow] = paint(LIGHT_RIG);
    const offsets = shadow?.kind === 'shadow' ? shadow.layers.map((layer) => layer.offset) : [];
    expect(offsets).toHaveLength(5);
    for (const [x, y] of offsets) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
    }
  });

  it('adds directional terms for an enabled key light', () => {
    const [shadow, body] = paint({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, enabled: true } });
    expect(shadow?.kind === 'shadow' && shadow.layers).toHaveLength(8);
    expect(body?.kind === 'body' && body.layers.length).toBe(1 + 4 + 1 + 8 + 1);
  });
});

function paint(settings: LightRigSettings) {
  return paintSurface(BOX, field(settings), SURFACE_MATERIAL);
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(resolveRig(settings));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
