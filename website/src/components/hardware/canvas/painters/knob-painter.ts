import type { Rgb, Rgba } from '../kit-tokens';
import type { LightField, LightTerm, Vector } from '../light-model';
import type { KnobMaterial, RecessMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape, StrokeGlow } from '../paint-ops';
import type { PartBoxes } from '../canvas-registry';
import {
  ambientLift,
  ambientOcclusion,
  conic,
  fill,
  highlightShare,
  inset,
  linear,
  mix,
  opaque,
  radial,
  rgbOf,
  scale,
  shadow,
  shadowShare,
  solid,
  stops,
  TRANSPARENT,
  WHITE,
  withAlpha,
} from './paint-helpers';
import { recessEdges, recessLook, recessRing, type Recess } from './recess-painter';

type KnobDial = {
  readonly turn: number;
  readonly scale: 'none' | 'arc' | 'dots' | 'lit-dots';
  readonly sweep: number;
  readonly dots: number;
};

type KnobScene = {
  readonly light: LightField;
  readonly material: KnobMaterial;
  readonly recess: RecessMaterial;
  readonly surface: string;
  readonly ink: Rgb;
};

type Drop = { readonly distance: number; readonly blur: number; readonly alpha: number };

const SHEEN_HIGHLIGHT = 0.22;
const SHEEN_SHADOW = 0.18;
const WALL_TOWARD_LIGHT = 0.4;
const WALL_AWAY_FROM_LIGHT = 0.6;
const WALL_STOPS: readonly [lit: number, dark: number] = [0.15, 0.85];
const RIM_ALPHA = 0.9;
const RIM_BLUR = 0.5;
const BEVEL_HIGHLIGHT = 0.35;
const BEVEL_SHADOW = 0.35;
const BEVEL_BLUR = 1.5;
const BRUSH: readonly (readonly [degrees: number, tone: 'hi' | 'lo', alpha: number])[] = [
  [0, 'hi', 0.62],
  [20, 'hi', 0.14],
  [86, 'lo', 0.3],
  [140, 'lo', 0.1],
  [178, 'hi', 0.36],
  [204, 'hi', 0.08],
  [266, 'lo', 0.26],
  [320, 'lo', 0.08],
  [360, 'hi', 0.62],
];
const STREAKS: readonly (readonly [degrees: number, tone: 'hi' | 'lo' | 'none'])[] = [
  [0, 'hi'],
  [0.7, 'none'],
  [1.3, 'lo'],
  [2.2, 'none'],
  [3.1, 'hi'],
];
const STREAK_ALPHA = 0.09;
const DROPS: readonly Drop[] = [
  { distance: 0.3, blur: 0.5, alpha: 0.6 },
  { distance: 1, blur: 1.4, alpha: 0.42 },
  { distance: 2.2, blur: 3, alpha: 0.26 },
  { distance: 4.5, blur: 6, alpha: 0.14 },
];
const POINTER_MIN_WIDTH = 1.5;
const POINTER_RADIUS = 1;
const POINTER_RING = 0.5;
const POINTER_RING_ALPHA = 0.42;
const POINTER_BLUR = 2;
const POINTER_BLUR_ALPHA = 0.26;
const LIT_WHITE = 0.22;
const LIT_GLOWS: readonly (readonly [blur: number, bloom: number])[] = [
  [1.5, 0.85],
  [5, 0.85],
  [12, 0.45],
];
const FULL_TURN = 360;
const OCCLUSION_REACH = 0.1;
const DOT_EPSILON = 1e-6;

function paintKnob(boxes: PartBoxes, dial: KnobDial, scene: KnobScene): PaintOp[] {
  const { border, padding } = boxes;
  const { light, material } = scene;
  const [main] = light.terms;
  const size = border.width;
  const hole = size * material.holeSize;
  const center: Vector = [border.x + size / 2, border.y + border.height / 2];
  const socket: Recess = { material: scene.recess, response: material.hole, surface: scene.surface };
  const drop = size * material.response.drop;
  const outer: ShadowLayer[] = [
    recessRing(recessLook(main, light, socket), hole),
    ...light.terms.flatMap((term) => recessEdges(term, light, socket, hole)),
    ...light.terms.flatMap((term) => dropShadows(term, light, drop, hole)),
    ...ambientOcclusion(light, size * OCCLUSION_REACH, hole),
  ];
  const wall = padding.x - border.x;
  const layers: BodyLayer[] = [
    fill(
      border,
      linear(
        main.shadeAngle,
        border,
        stops(
          [WALL_STOPS[0], opaque(mix(rgbOf(material.wall), main.color, WALL_TOWARD_LIGHT))],
          [WALL_STOPS[1], opaque(mix(rgbOf(material.wall), light.shadowColor, WALL_AWAY_FROM_LIGHT))]
        )
      )
    ),
    fill(
      border,
      radial(
        center,
        [size / 2, border.height / 2],
        stops(
          [1 - wall / (size / 2), TRANSPARENT],
          [1, withAlpha(light.shadowColor, material.wallShade * light.shadowStrength)]
        )
      )
    ),
    fill(padding, solid(opaque(rgbOf(material.cap)))),
    ...streaks(padding, center, main, light, material),
    fill(padding, conic(center, main.angle, brushStops(light, material))),
    ...light.terms.map((term) => sheen(padding, term, light)),
    ...light.terms.flatMap((term) => bevels(padding, term, light, material)).toReversed(),
    ...ambientLift(border, light),
  ];
  return [
    { kind: 'shadow', shape: border, layers: outer, clipOut: false, clip: null },
    { kind: 'body', layers, clip: null },
    ...scaleStrokes(center, size / 2 + hole + material.scale.gap, dial, scene),
    ...pointer(boxes, size, dial, scene),
  ];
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

function brushStops(light: LightField, material: KnobMaterial) {
  const hi = Math.min(1, material.brushed * light.highlightStrength);
  const lo = Math.min(1, material.brushed * light.shadowStrength);
  const [main] = light.terms;
  return stops(
    ...BRUSH.map(([degrees, tone, alpha]): [number, Rgba] => [
      degrees / FULL_TURN,
      tone === 'hi' ? withAlpha(main.color, hi * alpha) : withAlpha(light.shadowColor, lo * alpha),
    ])
  );
}

function streaks(padding: Shape, center: Vector, main: LightTerm, light: LightField, material: KnobMaterial) {
  if (material.streaks <= 0) return [];
  const alpha = STREAK_ALPHA * material.streaks;
  return [
    fill(
      padding,
      conic(
        center,
        main.angle,
        stops(
          ...STREAKS.map(([degrees, tone]): [number, Rgba] => [
            degrees / FULL_TURN,
            tone === 'none' ? TRANSPARENT : withAlpha(tone === 'hi' ? main.color : light.shadowColor, alpha),
          ])
        ),
        true
      )
    ),
  ];
}

function sheen(padding: Shape, term: LightTerm, light: LightField): BodyLayer {
  return fill(
    padding,
    linear(
      term.shadeAngle,
      padding,
      stops(
        [0, withAlpha(term.color, SHEEN_HIGHLIGHT * light.sheen * highlightShare(term, light))],
        [0.5, TRANSPARENT],
        [1, withAlpha(light.shadowColor, SHEEN_SHADOW * light.sheen * shadowShare(term, light))]
      )
    )
  );
}

function bevels(padding: Shape, term: LightTerm, light: LightField, material: KnobMaterial): BodyLayer[] {
  const gloss = material.response.highlight * light.highlightStrength * term.intensity;
  const bevel = material.bevel;
  return [
    shadow(term.shade, RIM_BLUR, 0, withAlpha(term.color, RIM_ALPHA * gloss)),
    shadow(scale(term.shade, bevel), bevel * BEVEL_BLUR, 0, withAlpha(term.color, BEVEL_HIGHLIGHT * gloss)),
    shadow(
      scale(term.toward, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(light.shadowColor, BEVEL_SHADOW * material.response.shadow * shadowShare(term, light))
    ),
  ].map((layer) => inset(padding, layer));
}

function scaleStrokes(center: Vector, radius: number, dial: KnobDial, scene: KnobScene): PaintOp[] {
  const { light, material } = scene;
  const start = FULL_TURN - dial.sweep / 2;
  const lit = mix(light.lamp.color, WHITE, LIT_WHITE);
  const glows: StrokeGlow[] = LIT_GLOWS.map(([blur, bloom]) => ({
    blur,
    color: withAlpha(light.lamp.color, bloom * light.lamp.glow),
  }));
  const arc = (at: Vector, sweep: number, color: Rgba, blur: number, haloes: readonly StrokeGlow[]): PaintOp => ({
    kind: 'stroke',
    center: at,
    radius,
    start,
    sweep,
    width: material.scale.arcWidth,
    dots: null,
    color,
    blur,
    glows: haloes,
    clip: null,
  });
  if (dial.scale === 'arc') {
    const [main] = light.terms;
    const recess: Recess = { material: scene.recess, response: material.arc, surface: scene.surface };
    const look = recessLook(main, light, recess);
    const edge = scene.recess.edge;
    const farEdge = withAlpha(mix(rgbOf(scene.surface), main.color, look.lit), look.lit * 5);
    return [
      arc(
        offset(center, scale(main.toward, edge)),
        dial.sweep,
        withAlpha(light.shadowColor, look.shaded),
        look.blur / 2,
        []
      ),
      arc(offset(center, scale(main.shade, edge)), dial.sweep, farEdge, look.blur / 2, []),
      arc(center, dial.sweep, look.nearFloor, 0, []),
      arc(center, dial.turn * dial.sweep, opaque(lit), 0, glows),
    ];
  }
  if (dial.scale === 'none') return [];
  const dots = (count: number, color: Rgba, haloes: readonly StrokeGlow[]): PaintOp => ({
    kind: 'stroke',
    center,
    radius,
    start,
    sweep: dial.sweep,
    width: material.scale.dotSize,
    dots: { count, step: dial.sweep / Math.max(1, dial.dots - 1) },
    color,
    blur: 0,
    glows: haloes,
    clip: null,
  });
  if (dial.scale === 'dots') return [dots(dial.dots, withAlpha(scene.ink, material.scale.printed), [])];
  const idle = opaque(mix(rgbOf(scene.recess.floor), light.lamp.color, light.lamp.idleTint));
  const litCount = Math.floor(dial.turn * (dial.dots - 1) + DOT_EPSILON) + 1;
  return [dots(dial.dots, idle, []), dots(litCount, opaque(lit), glows)];
}

function pointer(boxes: PartBoxes, size: number, dial: KnobDial, scene: KnobScene): PaintOp[] {
  const { light, material } = scene;
  const { border, padding } = boxes;
  const center: Vector = [border.x + border.width / 2, border.y + border.height / 2];
  const top = padding.y;
  const width = Math.max(POINTER_MIN_WIDTH, size * material.pointer.width);
  const height = size * material.pointer.length;
  const angle = (dial.turn - 0.5) * dial.sweep;
  const upright: Vector = [center[0], top + size * material.pointer.inset + height / 2];
  const [x, y] = rotateAbout(upright, center, angle);
  const shape: Shape = {
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    radii: [POINTER_RADIUS, POINTER_RADIUS, POINTER_RADIUS, POINTER_RADIUS],
    rotation: angle,
  };
  return [
    {
      kind: 'shadow',
      shape,
      layers: [
        shadow([0, 0], 0, POINTER_RING, withAlpha(light.shadowColor, POINTER_RING_ALPHA * light.shadowStrength)),
        shadow([0, 0], POINTER_BLUR, 0, withAlpha(light.shadowColor, POINTER_BLUR_ALPHA * light.shadowStrength)),
      ],
      clipOut: false,
      clip: null,
    },
    { kind: 'body', layers: [fill(shape, solid(opaque(rgbOf(material.pointer.color))))], clip: null },
  ];
}

function rotateAbout(point: Vector, pivot: Vector, degrees: number): Vector {
  const radians = (degrees * Math.PI) / (FULL_TURN / 2);
  const dx = point[0] - pivot[0];
  const dy = point[1] - pivot[1];
  return [
    pivot[0] + dx * Math.cos(radians) - dy * Math.sin(radians),
    pivot[1] + dx * Math.sin(radians) + dy * Math.cos(radians),
  ];
}

function offset(point: Vector, by: Vector): Vector {
  return [point[0] + by[0], point[1] + by[1]];
}

export { paintKnob };
export type { KnobDial, KnobScene };
