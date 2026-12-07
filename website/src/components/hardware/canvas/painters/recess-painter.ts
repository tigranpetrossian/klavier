import type { Rgb, Rgba } from '../kit-tokens';
import type { LightField, LocalLight } from '../light-model';
import type { RecessMaterial, RecessResponse } from '../materials';
import type { BodyLayer, Paint, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import {
  BLACK,
  fill,
  highlightOf,
  inset,
  lightsOn,
  linear,
  mix,
  rgbOf,
  scale,
  shadeOf,
  shadow,
  solid,
  stops,
  withAlpha,
} from './paint-helpers';

type Recess = { readonly material: RecessMaterial; readonly response: RecessResponse; readonly surface: Rgb };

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

function paintRecess(box: Shape, light: LightField, recess: Recess, body: RecessBody, panel: Shape | null): PaintOp[] {
  const lights = lightsOn(light, box);
  const [key] = lights;
  const look = recessLook(key, light, recess);
  const layers: BodyLayer[] = [fill(box, body.floor === 'flat' ? solid(look.nearFloor) : recessFloor(box, key, look))];
  if (body.reach !== null) layers.push(recessInner(box, key, look, body.reach));
  const opaque = look.fill >= 1;
  return [
    {
      kind: 'shadow',
      shape: box,
      layers: lights.flatMap((term) => recessEdges(term, light, recess, 0)),
      clipOut: !opaque,
      clip: panel,
      covered: opaque ? box : null,
    },
    { kind: 'body', layers, clip: panel, covered: null },
  ];
}

function recessLook(term: LocalLight, light: LightField, { material, response }: Recess): RecessLook {
  const fillAmount = Math.min(1, material.depth * response.depth);
  return {
    fill: fillAmount,
    lit: Math.min(1, material.highlight * response.highlight * highlightOf(term, light)),
    shaded: Math.min(1, material.shadow * response.shadow * shadeOf(term, light)),
    blur: material.softness * response.softness,
    nearFloor: withAlpha(rgbOf(material.deepFloor), fillAmount),
    farFloor: withAlpha(rgbOf(material.floor), fillAmount),
  };
}

function recessFloor(box: Shape, term: LocalLight, look: RecessLook): Paint {
  return linear(term.shadeAngle, box, stops([0, look.nearFloor], [1, look.farFloor]));
}

function recessEdges(term: LocalLight, light: LightField, recess: Recess, width: number): ShadowLayer[] {
  const look = recessLook(term, light, recess);
  const edge = recess.material.edge;
  const farEdge = withAlpha(mix(recess.surface, term.color, look.lit), look.lit * FAR_EDGE_ALPHA_GAIN);
  return [
    shadow(scale(term.shade, edge), look.blur, width, farEdge),
    shadow(scale(term.toward, edge), look.blur, width, withAlpha(light.shadow.color, look.shaded)),
  ];
}

function recessRing(look: RecessLook, width: number): ShadowLayer {
  return shadow([0, 0], look.blur, width, look.nearFloor);
}

function recessInner(box: Shape, term: LocalLight, look: RecessLook, reach: number): BodyLayer {
  return inset(
    box,
    shadow(scale(term.shade, reach), reach * 2, 0, withAlpha(BLACK, Math.min(1, look.shaded * INNER_ALPHA_GAIN)))
  );
}

export { paintRecess, recessEdges, recessLook, recessRing };
export type { Recess, RecessBody, RecessLook };
