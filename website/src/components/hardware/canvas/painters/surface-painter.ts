import type { Rgba } from '../kit-tokens';
import type { LightField, LocalLight, LocalLights } from '../light-model';
import type { SurfaceEdge, SurfaceMaterial } from '../materials';
import { UNTEXTURED, type BodyLayer, type Paint, type PaintOp, type ShadowLayer, type Shape } from '../paint-ops';
import {
  BLACK,
  dropShadows,
  fill,
  highlightOf,
  inset,
  lightsOn,
  linear,
  rgbOf,
  scale,
  shadow,
  stops,
  TRANSPARENT,
  withAlpha,
  type Drop,
} from './paint-helpers';

const OPAQUE: Rgba = [0, 0, 0, 1];
const VIGNETTE_BLUR = 70;
const VIGNETTE_ALPHA = 0.16;
const RIM_BLUR = 0.75;
const RIM_ALPHA = 0.85;
const AMBIENT_RIM_ALPHA = 0.15;
const CAST_DROPS: readonly Drop[] = [
  { distance: 2.6, blur: 3.6, alpha: 0.15 },
  { distance: 10.4, blur: 14.5, alpha: 0.075 },
  { distance: 26, blur: 36, alpha: 0.15 },
  { distance: 56, blur: 78, alpha: 0.13 },
];

function paintSurface(box: Shape, light: LightField, material: SurfaceMaterial): PaintOp[] {
  const lights = lightsOn(light, box);
  const outer: ShadowLayer[] = dropShadows(CAST_DROPS, lights, light, {
    height: material.shadow.reach,
    response: material.shadow,
    contact: material.contact,
    spread: 0,
    color: BLACK,
  });
  const vignette = withAlpha(light.shadow.color, VIGNETTE_ALPHA * material.vignette * light.shadow.occlusion);
  const layers: BodyLayer[] = [
    fill(box, surfacePaint(box, material)),
    inset(box, shadow([0, 0], VIGNETTE_BLUR, 0, vignette)),
    ...rims(box, lights, light, material),
  ];
  return [
    { kind: 'shadow', shape: box, layers: outer, clipOut: false, clip: null, covered: box },
    { kind: 'body', layers, clip: null, covered: null },
  ];
}

function rims(box: Shape, lights: LocalLights, light: LightField, { edge }: SurfaceMaterial): BodyLayer[] {
  const [main] = lights;
  const ambient = withAlpha(main.color, AMBIENT_RIM_ALPHA * edge.ambient * light.highlights);
  return [
    inset(box, shadow([0, 0], RIM_BLUR, edge.width, ambient)),
    ...lights.map((term) => litRim(box, term, light, edge)),
  ];
}

function litRim(box: Shape, term: LocalLight, light: LightField, edge: SurfaceEdge): BodyLayer {
  const color = withAlpha(term.color, RIM_ALPHA * edge.highlight * highlightOf(term, light));
  const fade = linear(
    term.shadeAngle,
    box,
    stops([0, OPAQUE], [edge.fade.start, OPAQUE], [edge.fade.end, TRANSPARENT])
  );
  return inset(box, shadow(scale(term.shade, edge.width), RIM_BLUR, 0, color), fade);
}

function surfacePaint(box: Shape, material: SurfaceMaterial): Paint {
  return {
    kind: 'lit',
    albedo: [...rgbOf(material.color), 1],
    roughness: material.roughness,
    metal: material.metal,
    dome: 0,
    height: 0,
    frame: box,
    texture: { ...UNTEXTURED, grain: material.grain, mottle: material.mottle },
  };
}

export { paintSurface };
