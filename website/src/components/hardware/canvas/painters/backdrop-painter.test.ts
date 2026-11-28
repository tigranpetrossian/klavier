import { describe, expect, it } from 'vitest';
import type { KitTokens } from '../kit-tokens';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, resolveRig, type LightRigSettings } from '../light-rig';
import { BACKDROP_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintBackdrop } from './backdrop-painter';

const BOX: Shape = { x: 0, y: 0, width: 1440, height: 900, radii: [0, 0, 0, 0], rotation: 0 };
const TOKENS: KitTokens = {
  pageColor: [0x17 / 255, 0x19 / 255, 0x16 / 255],
  inkColor: [0xee / 255, 0xf2 / 255, 0xe9 / 255],
  capLength: 40,
};

describe('paintBackdrop', () => {
  it('places the glow where the CSS radial gradient sat', () => {
    const [body] = paint(LIGHT_RIG);
    const glow = body?.kind === 'body' ? body.layers[1] : undefined;
    const radians = (-55 * Math.PI) / 180;
    expect(glow?.kind === 'fill' && glow.paint.kind === 'radial' && glow.paint).toMatchObject({
      radius: [1440 * 0.85, 900 * 0.85],
      stops: [{ at: 0 }, { at: 0.75 }],
    });
    const center = glow?.kind === 'fill' && glow.paint.kind === 'radial' ? glow.paint.center : [0, 0];
    expect(center[0]).toBeCloseTo(1440 * (0.5 + Math.sin(radians) * 0.45), 9);
    expect(center[1]).toBeCloseTo(900 * (0.5 - Math.cos(radians) * 0.55), 9);
  });

  it('adds a glow per light and leaves grain out when its amount is zero', () => {
    const keyed = paint({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, enabled: true } });
    const [body] = paintBackdrop(
      BOX,
      field(LIGHT_RIG),
      { ...BACKDROP_MATERIAL, grain: { ...BACKDROP_MATERIAL.grain, amount: 0 } },
      TOKENS
    );
    expect(keyed[0]?.kind === 'body' && keyed[0].layers.filter((layer) => layer.kind === 'fill')).toHaveLength(3);
    expect(body?.kind === 'body' && body.layers.some((layer) => layer.kind === 'grain')).toBe(false);
  });
});

function paint(settings: LightRigSettings) {
  return paintBackdrop(BOX, field(settings), BACKDROP_MATERIAL, TOKENS);
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(resolveRig(settings));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
