import { describe, expect, it } from 'vitest';
import type { KitTokens } from '../kit-tokens';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG, type LightRigSettings } from '../light-rig';
import { BACKDROP_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintBackdrop } from './backdrop-painter';
import { lightsOn } from './paint-helpers';

const BOX: Shape = { x: 0, y: 0, width: 1440, height: 900, radii: [0, 0, 0, 0], rotation: 0 };
const PANEL: Shape = { x: 36, y: 36, width: 1368, height: 828, radii: [28, 28, 28, 28], rotation: 0 };
const TOKENS: KitTokens = {
  pageColor: [0x17 / 255, 0x19 / 255, 0x16 / 255],
  inkColor: [0xee / 255, 0xf2 / 255, 0xe9 / 255],
  capLength: 40,
};

describe('paintBackdrop', () => {
  it('places the glow where the CSS radial gradient sat', () => {
    const [body] = paint(LIGHT_RIG);
    const glow = body?.kind === 'body' ? body.layers[1] : undefined;
    const [key] = lightsOn(field(LIGHT_RIG), BOX);
    expect(glow?.kind === 'fill' && glow.paint.kind === 'radial' && glow.paint).toMatchObject({
      radius: [1440 * 0.85, 900 * 0.85],
      stops: [{ at: 0 }, { at: 0.75 }],
    });
    const center = glow?.kind === 'fill' && glow.paint.kind === 'radial' ? glow.paint.center : [0, 0];
    expect(center[0]).toBeCloseTo(1440 * (0.5 + key.toward[0] * 0.45), 9);
    expect(center[1]).toBeCloseTo(900 * (0.5 + key.toward[1] * 0.55), 9);
  });

  it('adds a glow per light and leaves grain out when its amount is zero', () => {
    const lit = paint({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } });
    const [body] = paintBackdrop(
      BOX,
      field(LIGHT_RIG),
      { ...BACKDROP_MATERIAL, grain: { ...BACKDROP_MATERIAL.grain, amount: 0 } },
      TOKENS,
      PANEL
    );
    expect(lit[0]?.kind === 'body' && lit[0].layers.filter((layer) => layer.kind === 'fill')).toHaveLength(3);
    expect(body?.kind === 'body' && body.layers.some((layer) => layer.kind === 'grain')).toBe(false);
  });

  it('leaves the page under the panel to the panel', () => {
    const [body] = paint(LIGHT_RIG);
    expect(body?.kind === 'body' && body.covered).toEqual(PANEL);
  });
});

function paint(settings: LightRigSettings) {
  return paintBackdrop(BOX, field(settings), BACKDROP_MATERIAL, TOKENS, PANEL);
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(settings, stageOf(BOX));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
