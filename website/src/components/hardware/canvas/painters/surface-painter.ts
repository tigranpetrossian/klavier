import type { LightField, LocalLight } from '../light-model';
import type { SurfaceMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import { grainLayer } from './grain-layer';
import {
  BLACK,
  dropShadows,
  fill,
  highlightOf,
  inset,
  lightsOn,
  lit,
  opaque,
  rgbOf,
  scale,
  shadeOf,
  shadow,
  withAlpha,
  type DropStack,
} from './paint-helpers';

const EDGE_RIM_SPREAD = 1;
const EDGE_RIM_ALPHA = 0.55;
const VIGNETTE_BLUR = 70;
const VIGNETTE_ALPHA = 0.16;
const FLAT = 0;
const CHAMFER: readonly Chamfer[] = [
  { toward: 'shade', distance: 1, blur: 0, alpha: 0.6, tone: 'highlight' },
  { toward: 'light', distance: 1, blur: 0, alpha: 0.5, tone: 'shadow' },
  { toward: 'shade', distance: 3, blur: 5, alpha: 0.2, tone: 'highlight' },
  { toward: 'light', distance: 5, blur: 8, alpha: 0.26, tone: 'shadow' },
];
const DROPS: DropStack = [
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

function paintSurface(box: Shape, light: LightField, material: SurfaceMaterial): PaintOp[] {
  const lights = lightsOn(light, box);
  const [key] = lights;
  const edge = scale(key.shade, material.thickness);
  const outer: ShadowLayer[] = [
    shadow(edge, 0, 0, opaque(rgbOf(material.edge))),
    shadow(edge, 0, EDGE_RIM_SPREAD, withAlpha(BLACK, EDGE_RIM_ALPHA)),
    ...dropShadows(DROPS, lights, light, {
      height: material.shadow.reach,
      response: material.shadow,
      spread: 0,
      color: BLACK,
    }),
  ];
  const layers: BodyLayer[] = [
    fill(box, lit(rgbOf(material.color), { roughness: material.roughness, dome: FLAT }, box)),
    inset(
      box,
      shadow(
        [0, 0],
        VIGNETTE_BLUR,
        0,
        withAlpha(light.shadow.color, VIGNETTE_ALPHA * material.vignette * light.shadow.occlusion)
      )
    ),
    ...lights.flatMap((term) => chamfers(box, term, light, material.chamfer)).toReversed(),
  ];
  const grain = grainLayer(box, material.grain);
  if (grain !== null) layers.push(grain);
  return [
    { kind: 'shadow', shape: box, layers: outer, clipOut: false, clip: null, covered: box },
    { kind: 'body', layers, clip: null, covered: null },
  ];
}

function chamfers(box: Shape, term: LocalLight, light: LightField, chamfer: number): BodyLayer[] {
  return CHAMFER.map((layer) => {
    const direction = layer.toward === 'shade' ? term.shade : term.toward;
    const strength = layer.tone === 'highlight' ? highlightOf(term, light) : shadeOf(term, light);
    const color = layer.tone === 'highlight' ? term.color : light.shadow.color;
    return inset(
      box,
      shadow(scale(direction, layer.distance), layer.blur, 0, withAlpha(color, layer.alpha * chamfer * strength))
    );
  });
}

export { paintSurface };
