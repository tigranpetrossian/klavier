import type { KitTokens, Rgb, Rgba } from '../kit-tokens';
import { mixOklab, type LightField, type LightTerm } from '../light-model';
import type { BackdropMaterial } from '../materials';
import type { BodyLayer, PaintOp, Shape } from '../paint-ops';
import { grainLayer } from './grain-layer';
import { ambientLift } from './paint-helpers';

const GLOW_SIZE = 0.85;
const GLOW_REACH: readonly [x: number, y: number] = [0.45, 0.55];
const GLOW_FADE = 0.75;
const WHITE: Rgb = [1, 1, 1];

function paintBackdrop(box: Shape, light: LightField, material: BackdropMaterial, tokens: KitTokens): PaintOp[] {
  const page: Rgba = [...tokens.pageColor, 1];
  const layers: BodyLayer[] = [
    {
      kind: 'fill',
      area: box,
      paint: { kind: 'solid', color: page },
      mask: null,
      blend: 'normal',
      opacity: 1,
      blur: 0,
    },
    ...light.terms.map((term) => glow(box, term, material.glow, page)),
    ...ambientLift(box, light),
  ];
  const grain = grainLayer(box, material.grain);
  if (grain !== null) layers.push(grain);
  return [{ kind: 'body', layers, clip: null }];
}

function glow(box: Shape, term: LightTerm, amount: number, page: Rgba): BodyLayer {
  const lit = mixOklab([page[0], page[1], page[2]], WHITE, amount * term.intensity);
  return {
    kind: 'fill',
    area: box,
    paint: {
      kind: 'radial',
      center: [
        box.x + box.width * (0.5 + term.toward[0] * GLOW_REACH[0]),
        box.y + box.height * (0.5 + term.toward[1] * GLOW_REACH[1]),
      ],
      radius: [box.width * GLOW_SIZE, box.height * GLOW_SIZE],
      stops: [
        { at: 0, color: [...lit, 1] },
        { at: GLOW_FADE, color: page },
      ],
      repeating: false,
    },
    mask: null,
    blend: 'normal',
    opacity: 1,
    blur: 0,
  };
}

export { paintBackdrop };
