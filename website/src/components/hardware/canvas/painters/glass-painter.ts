import type { LightField } from '../light-model';
import type { ScreenMaterial } from '../materials';
import type { PaintOp, Shape } from '../paint-ops';
import { at, fill, lightsOn, opaque, radial, rgbOf, solid, stops, TRANSPARENT } from './paint-helpers';

const LIT_SIZE: readonly [x: number, y: number] = [1.1, 1];
const LIT_REACH: readonly [x: number, y: number] = [0.55, 0.75];
const LIT_FADE = 0.7;

function paintGlass(box: Shape, light: LightField, material: ScreenMaterial): PaintOp[] {
  const [main] = lightsOn(light, box);
  return [
    {
      kind: 'body',
      layers: [
        fill(box, solid(opaque(rgbOf(material.glass)))),
        fill(
          box,
          radial(
            at(box, [0.5 + main.toward[0] * LIT_REACH[0], 0.5 + main.toward[1] * LIT_REACH[1]]),
            [box.width * LIT_SIZE[0], box.height * LIT_SIZE[1]],
            stops([0, opaque(rgbOf(material.glassLit))], [LIT_FADE, TRANSPARENT])
          )
        ),
      ],
      clip: null,
      covered: null,
    },
  ];
}

export { paintGlass };
