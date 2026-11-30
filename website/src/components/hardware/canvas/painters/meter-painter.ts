import type { LightField } from '../light-model';
import type { MeterMaterial } from '../materials';
import type { PaintOp, Shape } from '../paint-ops';
import { fill, mix, rgbOf, shadow, solid, WHITE, withAlpha } from './paint-helpers';

const LIT_WHITE = 0.18;
const GLOWS: readonly (readonly [blur: number, alpha: number])[] = [
  [3, 0.8],
  [9, 0.4],
];

function paintSegment(box: Shape, zone: 'signal' | 'peak', glow: number, light: LightField, material: MeterMaterial) {
  const color = rgbOf(zone === 'peak' ? material.peak : material.signal);
  const off = withAlpha(color, material.offOpacity);
  const on = withAlpha(mix(color, WHITE, LIT_WHITE), 1);
  const body: [number, number, number, number] = [
    off[0] + (on[0] - off[0]) * glow,
    off[1] + (on[1] - off[1]) * glow,
    off[2] + (on[2] - off[2]) * glow,
    off[3] + (on[3] - off[3]) * glow,
  ];
  const ops: PaintOp[] = [];
  if (glow > 0) {
    ops.push({
      kind: 'shadow',
      shape: box,
      layers: GLOWS.map(([blur, alpha]) => shadow([0, 0], blur, 0, withAlpha(color, alpha * light.lamp.glow * glow))),
      clipOut: body[3] < 1,
      clip: null,
      covered: body[3] < 1 ? null : box,
    });
  }
  ops.push({ kind: 'body', layers: [fill(box, solid(body))], clip: null, covered: null });
  return ops;
}

export { paintSegment };
