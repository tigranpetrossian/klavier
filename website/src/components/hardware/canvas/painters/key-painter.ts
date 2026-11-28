import type { CssBox, Rgb, Rgba } from '../kit-tokens';
import type { LightField, LightTerm } from '../light-model';
import type { KeyMaterial, RecessMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import type { PartBoxes } from '../canvas-registry';
import {
  ambientLift,
  ambientOcclusion,
  fill,
  highlightShare,
  inset,
  linear,
  mix,
  opaque,
  rgbOf,
  scale,
  shadow,
  shadowShare,
  solid,
  stops,
  TRANSPARENT,
  withAlpha,
} from './paint-helpers';
import { recessEdges, recessLook, recessRing, type Recess } from './recess-painter';

type KeyPress = { readonly depth: number; readonly sunk: boolean };

type KeyFrame = { readonly boxes: PartBoxes; readonly sheen: CssBox };

type KeyLook = {
  readonly drop: number;
  readonly sink: number;
  readonly dim: number;
  readonly gloss: number;
  readonly edgeShade: number;
};

type Walls = {
  readonly base: Rgb;
  readonly top: Rgba;
  readonly right: Rgba;
  readonly bottom: Rgba;
  readonly left: Rgba;
};

type Drop = { readonly distance: number; readonly blur: number; readonly alpha: number };

const SHEEN_HIGHLIGHT = 0.3;
const SHEEN_SHADOW = 0.16;
const SHEEN_MIDDLE = 0.5;
const WALL_TOWARD_LIGHT = 0.4;
const WALL_AWAY_FROM_LIGHT = 0.6;
const LIT_FLOOR = 0.001;
const RIM_ALPHA = 0.85;
const RIM_BLUR = 0.5;
const BEVEL_HIGHLIGHT = 0.35;
const BEVEL_SHADOW = 0.3;
const BEVEL_BLUR = 1.5;
const SINK_REACH = 0.4;
const SINK_ALPHA = 0.42;
const DIM_SPREAD = 999;
const OCCLUSION_BLUR = 4;
const DROPS: readonly Drop[] = [
  { distance: 0.4, blur: 0.6, alpha: 0.6 },
  { distance: 1.2, blur: 1.8, alpha: 0.26 },
  { distance: 3, blur: 4, alpha: 0.14 },
];

function paintKey(
  frame: KeyFrame,
  light: LightField,
  material: KeyMaterial,
  recess: { readonly material: RecessMaterial; readonly surface: string },
  press: KeyPress
): PaintOp[] {
  const { border, padding, margin: hole } = frame.boxes;
  const [main] = light.terms;
  const look = keyLook(light, material, press);
  const socket: Recess = { material: recess.material, response: material.hole, surface: recess.surface };
  const outer: ShadowLayer[] =
    hole > 0
      ? [
          recessRing(recessLook(main, light, socket), hole),
          ...light.terms.flatMap((term) => recessEdges(term, light, socket, hole)),
        ]
      : [];
  outer.push(
    ...light.terms.flatMap((term) => dropShadows(term, light, look.drop, hole)),
    ...ambientOcclusion(light, OCCLUSION_BLUR, hole)
  );
  const walls = wallColors(main, light, material, press.sunk);
  const startCorner = border.radii[0];
  const endCorner = border.radii[1];
  const wall = padding.y - border.y;
  const layers: BodyLayer[] = [
    fill(border, solid(opaque(walls.base))),
    fill(border, linear(90, border, wallStops(border.width, wall, startCorner, endCorner, walls.left, walls.right))),
    fill(
      border,
      linear(
        180,
        border,
        wallStops(
          border.height,
          wall,
          Math.min(startCorner, endCorner),
          Math.min(startCorner, endCorner),
          walls.top,
          walls.bottom
        )
      )
    ),
    fill(padding, solid(opaque(rgbOf(material.cap)))),
    ...light.terms.map((term) => sheen(padding, frame.sheen, term, light)),
    ...light.terms.flatMap((term) => bevels(padding, term, light, material, look)).toReversed(),
    ...ambientLift(border, light),
  ];
  return [
    { kind: 'shadow', shape: border, layers: outer, clipOut: false, clip: null },
    { kind: 'body', layers, clip: null },
  ];
}

function keyLook(light: LightField, material: KeyMaterial, press: KeyPress): KeyLook {
  const pressed = Math.min(1, press.depth);
  return {
    drop: material.response.drop * (1 - pressed),
    sink: material.press * press.depth,
    dim: material.pressedShade * press.depth,
    gloss: material.response.highlight * light.highlightStrength * (1 - pressed),
    edgeShade: material.response.shadow * light.shadowStrength * (1 - pressed),
  };
}

function dropShadows(term: LightTerm, light: LightField, drop: number, hole: number): ShadowLayer[] {
  const reach = drop * term.elevation;
  return DROPS.map((layer) =>
    shadow(
      scale(term.shade, reach * layer.distance),
      reach * layer.blur,
      hole,
      withAlpha(light.shadowColor, layer.alpha * shadowShare(term, light))
    )
  );
}

function wallColors(term: LightTerm, light: LightField, material: KeyMaterial, sunk: boolean): Walls {
  const wall = rgbOf(material.wall);
  const away = mix(wall, light.shadowColor, WALL_AWAY_FROM_LIGHT);
  const toward = sunk ? away : mix(wall, term.color, WALL_TOWARD_LIGHT);
  const lit = {
    top: Math.max(LIT_FLOOR, term.shade[1]),
    right: Math.max(LIT_FLOOR, term.toward[0]),
    bottom: Math.max(LIT_FLOOR, term.toward[1]),
    left: Math.max(LIT_FLOOR, term.shade[0]),
  };
  const side = (facing: number, opposite: number): Rgba =>
    withAlpha(mix(toward, away, opposite / (facing + opposite)), Math.min(1, facing + opposite));
  return {
    base: mix(toward, away, 0.5),
    top: side(lit.top, lit.bottom),
    right: side(lit.right, lit.left),
    bottom: side(lit.bottom, lit.top),
    left: side(lit.left, lit.right),
  };
}

function wallStops(length: number, wall: number, start: number, end: number, first: Rgba, last: Rgba) {
  const at = (px: number) => px / Math.max(1e-6, length);
  return stops([at(wall), first], [at(start), TRANSPARENT], [1 - at(end), TRANSPARENT], [1 - at(wall), last]);
}

function sheen(padding: Shape, frame: CssBox, term: LightTerm, light: LightField): BodyLayer {
  return fill(
    padding,
    linear(
      term.shadeAngle,
      frame,
      stops(
        [0, withAlpha(term.color, SHEEN_HIGHLIGHT * light.sheen * highlightShare(term, light))],
        [SHEEN_MIDDLE, TRANSPARENT],
        [1, withAlpha(light.shadowColor, SHEEN_SHADOW * light.sheen * shadowShare(term, light))]
      )
    )
  );
}

function bevels(padding: Shape, term: LightTerm, light: LightField, material: KeyMaterial, look: KeyLook) {
  const bevel = material.bevel;
  const shade = light.shadowColor;
  return [
    shadow(term.shade, RIM_BLUR, 0, withAlpha(term.color, RIM_ALPHA * look.gloss * term.intensity)),
    shadow(
      scale(term.shade, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(term.color, BEVEL_HIGHLIGHT * look.gloss * term.intensity)
    ),
    shadow(
      scale(term.toward, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(shade, BEVEL_SHADOW * look.edgeShade * term.share)
    ),
    shadow(
      scale(term.shade, look.sink * SINK_REACH),
      look.sink,
      0,
      withAlpha(shade, SINK_ALPHA * light.shadowStrength * term.share)
    ),
    shadow([0, 0], 0, DIM_SPREAD, withAlpha(shade, look.dim)),
  ].map((layer) => inset(padding, layer));
}

export { paintKey };
export type { KeyFrame, KeyPress };
