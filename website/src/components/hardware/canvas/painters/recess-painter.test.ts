import { describe, expect, it } from 'vitest';
import type { Rgb } from '../kit-tokens';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG, type LightRigSettings } from '../light-rig';
import { KEY_BAY_MATERIAL, RECESS_MATERIAL, RULE_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintRecess } from './recess-painter';

const BOX: Shape = { x: 10, y: 20, width: 300, height: 148, radii: [8, 8, 8, 8], rotation: 0 };
const FLAT = { floor: 'flat', reach: null } as const;
const SURFACE: Rgb = [0.5, 0.52, 0.47];
const KEY_BAY = { material: RECESS_MATERIAL, response: KEY_BAY_MATERIAL.recess, surface: SURFACE };

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintRecess', () => {
  it('clips its edges out from under a translucent floor only', () => {
    const rule = paintRecess(BOX, field(LIGHT_RIG), { ...KEY_BAY, response: RULE_MATERIAL.recess }, FLAT);
    const bay = paintRecess(BOX, field(LIGHT_RIG), KEY_BAY, FLAT);
    expect(rule[0]?.kind === 'shadow' && rule[0].clipOut).toBe(true);
    expect(bay[0]?.kind === 'shadow' && bay[0].clipOut).toBe(false);
  });
});

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(settings, stageOf(PANEL));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
