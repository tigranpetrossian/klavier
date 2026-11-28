import type { LightField, LightTerm } from '../light-model';
import type { SurfaceMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import { grainLayer } from './grain-layer';
import {
  ambientLift,
  ambientOcclusion,
  at,
  BLACK,
  fill,
  highlightShare,
  inset,
  linear,
  opaque,
  radial,
  rgbOf,
  scale,
  shadow,
  shadowShare,
  stops,
  TRANSPARENT,
  withAlpha,
} from './paint-helpers';

const SHEEN_SIZE: readonly [x: number, y: number] = [0.8, 1.3];
const SHEEN_REACH: readonly [x: number, y: number] = [0.62, 0.85];
const SHEEN_FADE = 0.72;
const SHEEN_ALPHA = 0.2;
const BASE_STOP = 0.41;
const EDGE_RIM_SPREAD = 1;
const EDGE_RIM_ALPHA = 0.55;
const VIGNETTE_BLUR = 70;
const VIGNETTE_ALPHA = 0.16;
const OCCLUSION_BLUR = 24;
const CHAMFER: readonly Chamfer[] = [
  { toward: 'shade', distance: 1, blur: 0, alpha: 0.6, tone: 'highlight' },
  { toward: 'light', distance: 1, blur: 0, alpha: 0.5, tone: 'shadow' },
  { toward: 'shade', distance: 3, blur: 5, alpha: 0.2, tone: 'highlight' },
  { toward: 'light', distance: 5, blur: 8, alpha: 0.26, tone: 'shadow' },
];
const DROPS: readonly Drop[] = [
  { distance: 8, blur: 10, alpha: 0.4 },
  { distance: 24, blur: 36, alpha: 0.4 },
  { distance: 60, blur: 110, alpha: 0.45 },
];

type Chamfer = {
  readonly toward: 'light' | 'shade';
  readonly distance: number;
  readonly blur: number;
  readonly alpha: number;
  readonly tone: 'highlight' | 'shadow';
};

type Drop = { readonly distance: number; readonly blur: number; readonly alpha: number };

function paintSurface(box: Shape, light: LightField, material: SurfaceMaterial): PaintOp[] {
  const [main] = light.terms;
  const edge = scale(main.shade, material.thickness);
  const outer: ShadowLayer[] = [
    shadow(edge, 0, 0, opaque(rgbOf(material.edge))),
    shadow(edge, 0, EDGE_RIM_SPREAD, withAlpha(BLACK, EDGE_RIM_ALPHA)),
    ...light.terms.flatMap((term) => dropShadows(term, light, material.drop)),
    ...ambientOcclusion(light, OCCLUSION_BLUR, 0),
  ];
  const layers: BodyLayer[] = [
    fill(
      box,
      linear(
        main.shadeAngle,
        box,
        stops(
          [0, opaque(rgbOf(material.lit))],
          [BASE_STOP, opaque(rgbOf(material.base))],
          [1, opaque(rgbOf(material.shade))]
        )
      )
    ),
    ...light.terms.flatMap((term) => sheens(box, term, light)),
    inset(
      box,
      shadow(
        [0, 0],
        VIGNETTE_BLUR,
        0,
        withAlpha(light.shadowColor, VIGNETTE_ALPHA * material.vignette * light.shadowStrength)
      )
    ),
    ...light.terms.flatMap((term) => chamfers(box, term, light, material.chamfer)).toReversed(),
    ...ambientLift(box, light),
  ];
  const grain = grainLayer(box, material.grain);
  if (grain !== null) layers.push(grain);
  return [
    { kind: 'shadow', shape: box, layers: outer, clipOut: false, clip: null },
    { kind: 'body', layers, clip: null },
  ];
}

function dropShadows(term: LightTerm, light: LightField, drop: number): ShadowLayer[] {
  const reach = drop * term.elevation;
  return DROPS.map((layer) =>
    shadow(
      scale(term.shade, layer.distance * reach),
      layer.blur * reach,
      0,
      withAlpha(BLACK, layer.alpha * shadowShare(term, light))
    )
  );
}

function sheens(box: Shape, term: LightTerm, light: LightField): BodyLayer[] {
  const glow = (direction: readonly [number, number], color: readonly [number, number, number], alpha: number) =>
    fill(
      box,
      radial(
        at(box, [0.5 + direction[0] * SHEEN_REACH[0], 0.5 + direction[1] * SHEEN_REACH[1]]),
        [box.width * SHEEN_SIZE[0], box.height * SHEEN_SIZE[1]],
        stops([0, withAlpha(color, alpha)], [SHEEN_FADE, TRANSPARENT])
      )
    );
  return [
    glow(term.shade, light.shadowColor, SHEEN_ALPHA * light.sheen * shadowShare(term, light)),
    glow(term.toward, term.color, SHEEN_ALPHA * light.sheen * highlightShare(term, light)),
  ];
}

function chamfers(box: Shape, term: LightTerm, light: LightField, chamfer: number): BodyLayer[] {
  return CHAMFER.map((layer) => {
    const direction = layer.toward === 'shade' ? term.shade : term.toward;
    const strength = layer.tone === 'highlight' ? highlightShare(term, light) : shadowShare(term, light);
    const color = layer.tone === 'highlight' ? term.color : light.shadowColor;
    return inset(
      box,
      shadow(scale(direction, layer.distance), layer.blur, 0, withAlpha(color, layer.alpha * chamfer * strength))
    );
  });
}

export { paintSurface };
