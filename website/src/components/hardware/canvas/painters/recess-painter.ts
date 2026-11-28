import type { Rgba } from '../kit-tokens';
import type { LightField, LightTerm } from '../light-model';
import type { RecessMaterial, RecessResponse } from '../materials';
import type { BodyLayer, Paint, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import { BLACK, fill, inset, linear, mix, rgbOf, scale, shadow, solid, stops, withAlpha } from './paint-helpers';

type Recess = { readonly material: RecessMaterial; readonly response: RecessResponse; readonly surface: string };

type RecessLook = {
  readonly fill: number;
  readonly lit: number;
  readonly shaded: number;
  readonly blur: number;
  readonly nearFloor: Rgba;
  readonly farFloor: Rgba;
};

type RecessBody = { readonly floor: 'flat' | 'gradient'; readonly reach: number | null };

const FAR_EDGE_ALPHA_GAIN = 5;
const INNER_ALPHA_GAIN = 2;

function paintRecess(box: Shape, light: LightField, recess: Recess, body: RecessBody): PaintOp[] {
  const [main] = light.terms;
  const look = recessLook(main, light, recess);
  const layers: BodyLayer[] = [fill(box, body.floor === 'flat' ? solid(look.nearFloor) : recessFloor(box, main, look))];
  if (body.reach !== null) layers.push(recessInner(box, main, look, body.reach));
  return [
    {
      kind: 'shadow',
      shape: box,
      layers: light.terms.flatMap((term) => recessEdges(term, light, recess, 0)),
      clipOut: look.fill < 1,
      clip: null,
    },
    { kind: 'body', layers, clip: null },
  ];
}

function recessLook(term: LightTerm, light: LightField, { material, response }: Recess): RecessLook {
  const fillAmount = Math.min(1, material.depth * response.depth);
  return {
    fill: fillAmount,
    lit: Math.min(1, material.highlight * response.highlight * light.highlightStrength * term.intensity),
    shaded: Math.min(1, material.shadow * response.shadow * light.shadowStrength * term.share),
    blur: material.softness * response.softness,
    nearFloor: withAlpha(rgbOf(material.deepFloor), fillAmount),
    farFloor: withAlpha(rgbOf(material.floor), fillAmount),
  };
}

function recessFloor(box: Shape, term: LightTerm, look: RecessLook): Paint {
  return linear(term.shadeAngle, box, stops([0, look.nearFloor], [1, look.farFloor]));
}

function recessEdges(term: LightTerm, light: LightField, recess: Recess, width: number): ShadowLayer[] {
  const look = recessLook(term, light, recess);
  const edge = recess.material.edge;
  const farEdge = withAlpha(mix(rgbOf(recess.surface), term.color, look.lit), look.lit * FAR_EDGE_ALPHA_GAIN);
  return [
    shadow(scale(term.shade, edge), look.blur, width, farEdge),
    shadow(scale(term.toward, edge), look.blur, width, withAlpha(light.shadowColor, look.shaded)),
  ];
}

function recessRing(look: RecessLook, width: number): ShadowLayer {
  return shadow([0, 0], look.blur, width, look.nearFloor);
}

function recessInner(box: Shape, term: LightTerm, look: RecessLook, reach: number): BodyLayer {
  return inset(
    box,
    shadow(scale(term.shade, reach), reach * 2, 0, withAlpha(BLACK, Math.min(1, look.shaded * INNER_ALPHA_GAIN)))
  );
}

export { paintRecess, recessEdges, recessLook, recessRing };
export type { Recess, RecessBody, RecessLook };
