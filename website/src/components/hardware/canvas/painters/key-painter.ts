import type { CssBox, Rgb, Rgba } from '../kit-tokens';
import type { LightField, LocalLight } from '../light-model';
import type { KeyMaterial, RecessMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import type { PartBoxes } from '../canvas-registry';
import {
  dropShadows,
  fill,
  highlightOf,
  inset,
  lightsOn,
  linear,
  lit,
  mix,
  opaque,
  rgbOf,
  scale,
  shadeOf,
  shadow,
  solid,
  stops,
  TRANSPARENT,
  withAlpha,
  type DropStack,
} from './paint-helpers';
import { recessEdges, recessLook, recessRing, type Recess } from './recess-painter';

type KeyPress = { readonly depth: number; readonly sunk: boolean };

type KeyFrame = { readonly boxes: PartBoxes; readonly face: CssBox };

type KeyLook = {
  readonly height: number;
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
const DROPS: DropStack = [
  { distance: 0.4, blur: 0.6, alpha: 0.6 },
  { distance: 1.2, blur: 1.8, alpha: 0.26 },
  { distance: 3, blur: 4, alpha: 0.14 },
];

function paintKey(
  frame: KeyFrame,
  light: LightField,
  material: KeyMaterial,
  recess: { readonly material: RecessMaterial; readonly surface: Rgb },
  press: KeyPress
): PaintOp[] {
  const { border, padding, margin: hole } = frame.boxes;
  const lights = lightsOn(light, border);
  const [main] = lights;
  const look = keyLook(light, material, press);
  const socket: Recess = { material: recess.material, response: material.hole, surface: recess.surface };
  const outer: ShadowLayer[] =
    hole > 0
      ? [
          recessRing(recessLook(main, light, socket), hole),
          ...lights.flatMap((term) => recessEdges(term, light, socket, hole)),
        ]
      : [];
  outer.push(
    ...dropShadows(DROPS, lights, light, {
      height: look.height,
      response: material.shadow,
      spread: hole,
      color: light.shadow.color,
    })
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
    fill(padding, lit(rgbOf(material.cap), material, frame.face)),
    inset(padding, shadow([0, 0], 0, DIM_SPREAD, withAlpha(light.shadow.color, look.dim))),
    ...lights.flatMap((term) => bevels(padding, term, light, material, look)).toReversed(),
  ];
  return [
    { kind: 'shadow', shape: border, layers: outer, clipOut: false, clip: null, covered: border },
    { kind: 'body', layers, clip: null, covered: null },
  ];
}

function keyLook(light: LightField, material: KeyMaterial, press: KeyPress): KeyLook {
  const pressed = Math.min(1, press.depth);
  return {
    height: material.shadow.reach * (1 - pressed),
    sink: material.press * press.depth,
    dim: material.pressedShade * press.depth,
    gloss: material.edge.highlight * (1 - pressed),
    edgeShade: material.edge.shadow * (1 - pressed),
  };
}

function wallColors(term: LocalLight, light: LightField, material: KeyMaterial, sunk: boolean): Walls {
  const wall = rgbOf(material.wall);
  const away = mix(wall, light.shadow.color, WALL_AWAY_FROM_LIGHT);
  const toward = sunk ? away : mix(wall, term.color, WALL_TOWARD_LIGHT);
  const facing = {
    top: Math.max(LIT_FLOOR, term.shade[1]),
    right: Math.max(LIT_FLOOR, term.toward[0]),
    bottom: Math.max(LIT_FLOOR, term.toward[1]),
    left: Math.max(LIT_FLOOR, term.shade[0]),
  };
  const side = (lit: number, opposite: number): Rgba =>
    withAlpha(mix(toward, away, opposite / (lit + opposite)), Math.min(1, lit + opposite));
  return {
    base: mix(toward, away, 0.5),
    top: side(facing.top, facing.bottom),
    right: side(facing.right, facing.left),
    bottom: side(facing.bottom, facing.top),
    left: side(facing.left, facing.right),
  };
}

function wallStops(length: number, wall: number, start: number, end: number, first: Rgba, last: Rgba) {
  const at = (px: number) => px / Math.max(1e-6, length);
  return stops([at(wall), first], [at(start), TRANSPARENT], [1 - at(end), TRANSPARENT], [1 - at(wall), last]);
}

function bevels(padding: Shape, term: LocalLight, light: LightField, material: KeyMaterial, look: KeyLook) {
  const bevel = material.bevel;
  const shade = light.shadow.color;
  return [
    shadow(term.shade, RIM_BLUR, 0, withAlpha(term.color, RIM_ALPHA * look.gloss * highlightOf(term, light))),
    shadow(
      scale(term.shade, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(term.color, BEVEL_HIGHLIGHT * look.gloss * highlightOf(term, light))
    ),
    shadow(
      scale(term.toward, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(shade, BEVEL_SHADOW * look.edgeShade * shadeOf(term, light))
    ),
    shadow(
      scale(term.shade, look.sink * SINK_REACH),
      look.sink,
      0,
      withAlpha(shade, SINK_ALPHA * shadeOf(term, light))
    ),
  ].map((layer) => inset(padding, layer));
}

export { paintKey };
export type { KeyFrame, KeyPress };
