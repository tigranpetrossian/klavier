import { describe, expect, it } from 'vitest';
import { parseColor } from '../kit-tokens';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG } from '../light-rig';
import { RECESS_MATERIAL, SCREEN_MATERIAL, SELECTOR_MATERIAL, type SelectorMaterial } from '../materials';
import type { Shape } from '../paint-ops';
import { paintLifted } from './lifted-painter';

const BOX: Shape = { x: 0, y: 0, width: 290, height: 140, radii: [9, 9, 9, 9], rotation: 0 };

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintLifted', () => {
  it('draws the pixel grid only on screens that show it', () => {
    const [withGrid] = paintLifted(BOX, { kind: 'glass', grid: true }, scene());
    const [withoutGrid] = paintLifted(BOX, { kind: 'glass', grid: false }, scene());
    const layers = (op: typeof withGrid) => (op?.kind === 'body' ? op.layers.length : 0);
    expect(layers(withGrid) - layers(withoutGrid)).toBe(2);
  });

  it('casts the popup shadow away from the light', () => {
    const drops = popupDrops(SELECTOR_MATERIAL);
    expect(drops).toHaveLength(3);
    for (const drop of drops) expect(drop.offset[1]).toBeGreaterThan(0);
  });

  it('paints the menu contact shadow in the selector menu contact color', () => {
    const [contact] = popupDrops({ menuContact: { color: '#ff000080', distance: 3, blur: 4 } });
    expect(contact?.color).toEqual(parseColor('#ff000080'));
  });
});

function popupDrops(selector: SelectorMaterial) {
  const [shadow] = paintLifted(BOX, { kind: 'popup' }, { ...scene(), selector });
  return shadow?.kind === 'shadow' ? shadow.layers.slice(1) : [];
}

function scene() {
  return { light: field(), screen: SCREEN_MATERIAL, recess: RECESS_MATERIAL, selector: SELECTOR_MATERIAL };
}

function field(): LightField {
  const resolved = lightField(LIGHT_RIG, stageOf(PANEL));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
