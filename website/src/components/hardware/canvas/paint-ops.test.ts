import { describe, expect, it } from 'vitest';
import { blurredDisk } from './blurred-disk';
import { packOps, type PackedOp, type ShadowLayer, type ShadowOp, type Shape } from './paint-ops';

const VISIBLE_ALPHA = 0.5 / 255;
const KNOB: Shape = { x: 100, y: 100, width: 80, height: 80, radii: [40, 40, 40, 40], rotation: 0 };
const CONTACT: ShadowLayer = { offset: [0, 2], blur: 4, spread: 0, color: [0, 0, 0, 0.6] };

describe('packOps', () => {
  it('draws nothing for a shadow too faint to change a pixel', () => {
    expect(packOps([knobShadow([{ ...CONTACT, color: [0, 0, 0, 0] }])])).toEqual([]);
    expect(packOps([knobShadow([{ ...CONTACT, blur: 2000, color: [0, 0, 0, 0.2] }])])).toEqual([]);
  });

  it('keeps an invisible layer from widening the drawn area', () => {
    const alone = packed(knobShadow([CONTACT]));
    const withFaint = packed(knobShadow([CONTACT, { ...CONTACT, blur: 2000, color: [0, 0, 0, 0.2] }]));
    expect(withFaint?.bounds).toEqual(alone?.bounds);
  });

  it('keeps the reach of a strong blur at three sigmas', () => {
    const strong = packed(knobShadow([{ ...CONTACT, offset: [0, 0], blur: 40, color: [0, 0, 0, 1] }]));
    expect(strong?.bounds.width).toBeCloseTo(KNOB.width + 2 * (3 * 20 + 1), 6);
  });

  it('trims a faint blur without cutting off anything visible', () => {
    for (const [blur, alpha] of [
      [40, 0.3],
      [120, 0.14],
      [400, 0.26],
    ]) {
      const layer: ShadowLayer = { offset: [0, 0], blur, spread: 0, color: [0, 0, 0, alpha] };
      const shadow = packed(knobShadow([layer]));
      if (shadow === undefined) throw new Error('visible shadow was dropped');
      const reach = shadow.bounds.width / 2;
      expect(reach).toBeLessThanOrEqual(KNOB.width / 2 + 1.5 * blur + 1);
      expect(alpha * blurredDisk(reach, KNOB.width / 2, blur / 2)).toBeLessThan(VISIBLE_ALPHA);
    }
  });
});

function packed(op: ShadowOp): PackedOp | undefined {
  return packOps([op])[0];
}

function knobShadow(layers: readonly ShadowLayer[]): ShadowOp {
  return { kind: 'shadow', shape: KNOB, layers, clipOut: false, clip: null, covered: KNOB };
}
