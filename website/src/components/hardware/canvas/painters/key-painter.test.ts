import { describe, expect, it } from 'vitest';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, resolveRig, type LightRigSettings } from '../light-rig';
import { KEY_MATERIAL, LAMP_MATERIAL, RECESS_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintKey } from './key-painter';
import { paintLamp } from './lamp-painter';

const BORDER: Shape = { x: 100, y: 50, width: 90, height: 30, radii: [7, 7, 7, 7], rotation: 0 };
const PADDING: Shape = { x: 101, y: 51, width: 88, height: 28, radii: [6, 6, 6, 6], rotation: 0 };
const LAMP: Shape = { x: 120, y: 62, width: 8, height: 6, radii: [2, 2, 2, 2], rotation: 0 };
const RECESS = { material: RECESS_MATERIAL, surface: '#818578' };

describe('paintKey', () => {
  it('drops its shadow and gloss once pressed', () => {
    const [up] = paintKey(key(), field(LIGHT_RIG), KEY_MATERIAL, RECESS, { depth: 0, sunk: false });
    const [down] = paintKey(key(), field(LIGHT_RIG), KEY_MATERIAL, RECESS, { depth: 1, sunk: true });
    const blur = (op: typeof up) => (op?.kind === 'shadow' ? op.layers.map((layer) => layer.blur) : []);
    expect(Math.max(...blur(up))).toBeGreaterThan(0);
    expect(blur(down).slice(-3)).toEqual([0, 0, 0]);
  });
});

describe('paintLamp', () => {
  it('adds the core and bloom only while lit', () => {
    expect(paintLamp(LAMP, field(LIGHT_RIG), LAMP_MATERIAL, 0)).toHaveLength(2);
    expect(paintLamp(LAMP, field(LIGHT_RIG), LAMP_MATERIAL, 1)).toHaveLength(4);
  });
});

function key() {
  return { boxes: { border: BORDER, padding: PADDING, margin: 0.5, marks: [] }, sheen: PADDING };
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(resolveRig(settings));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
