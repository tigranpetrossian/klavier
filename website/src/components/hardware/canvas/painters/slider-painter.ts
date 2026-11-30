import type { Rgb, Rgba } from '../kit-tokens';
import type { LightField, LocalLight } from '../light-model';
import type { SliderMaterial } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import type { PartBoxes } from '../canvas-registry';
import {
  dropShadows,
  fill,
  highlightOf,
  inflate,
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

type Orientation = 'vertical' | 'horizontal';

type StripsDial = {
  readonly orientation: Orientation;
  readonly turn: number;
  readonly fill: boolean;
  readonly meter: number | null;
};

const WALL_TOWARD_LIGHT = 0.4;
const WALL_AWAY_FROM_LIGHT = 0.6;
const WALL_STOPS: readonly [lit: number, dark: number] = [0.15, 0.85];
const SCOOP: readonly (readonly [at: number, tone: 'hi' | 'lo', alpha: number])[] = [
  [0, 'hi', 0.5],
  [0.14, 'hi', 0.14],
  [0.5, 'lo', 0.24],
  [0.88, 'hi', 0.24],
  [1, 'lo', 0.2],
];
const RIM_ALPHA = 0.85;
const RIM_BLUR = 0.5;
const BEVEL_HIGHLIGHT = 0.35;
const BEVEL_SHADOW = 0.3;
const BEVEL_BLUR = 1.5;
const OUTLINE = 0.5;
const OUTLINE_ALPHA = 0.6;
const DROPS: DropStack = [
  { distance: 0.4, blur: 0.6, alpha: 0.6 },
  { distance: 1.2, blur: 1.6, alpha: 0.26 },
  { distance: 2.8, blur: 3.6, alpha: 0.14 },
];
const RIDGE_INSET = 3;
const RIDGE_RADIUS = 1;
const RIDGE_ALPHA = 0.5;
const RIDGE_STOPS: readonly [clear: number, shade: number, light: number] = [1.6, 2.3, 3];
const RIDGE_MASK: readonly (readonly [at: number, shown: boolean])[] = [
  [0, true],
  [0.3, true],
  [0.31, false],
  [0.69, false],
  [0.7, true],
  [1, true],
];
const LINE_INSET = 3;
const LINE_THICKNESS = 2;
const LINE_RADIUS = 1;
const LINE_RING_ALPHA = 0.42;
const LINE_BLUR = 2;
const LINE_BLUR_ALPHA = 0.26;
const STRIPS_INSET = 2;
const STRIP_GAP = 1;
const STRIP_GLOWS: readonly (readonly [blur: number, bloom: number])[] = [
  [3, 0.85],
  [8, 0.45],
];
const TRAVEL_ANGLE: Readonly<Record<Orientation, number>> = { vertical: 180, horizontal: 90 };
const STRIP_ANGLE: Readonly<Record<Orientation, number>> = { vertical: 0, horizontal: 90 };
const FULL_ROUND = 999;
const MINOR_TICK_OPACITY = 0.6;
const OPAQUE: Rgba = [0, 0, 0, 1];

function paintThumb(
  boxes: PartBoxes,
  orientation: Orientation,
  light: LightField,
  material: SliderMaterial
): PaintOp[] {
  const { border, padding } = boxes;
  const lights = lightsOn(light, border);
  const [main] = lights;
  const travel = TRAVEL_ANGLE[orientation];
  const outer: ShadowLayer[] = [
    shadow([0, 0], 0, OUTLINE, withAlpha(light.shadow.color, OUTLINE_ALPHA * light.shadow.strength)),
    ...dropShadows(DROPS, lights, light, {
      height: material.shadow.reach,
      response: material.shadow,
      spread: 0,
      color: light.shadow.color,
    }),
  ];
  const layers: BodyLayer[] = [
    fill(
      border,
      linear(
        main.shadeAngle,
        border,
        stops(
          [WALL_STOPS[0], opaque(mix(rgbOf(material.wall), main.color, WALL_TOWARD_LIGHT))],
          [WALL_STOPS[1], opaque(mix(rgbOf(material.wall), light.shadow.color, WALL_AWAY_FROM_LIGHT))]
        )
      )
    ),
    fill(padding, lit(rgbOf(material.cap), material, padding)),
    fill(padding, linear(travel, padding, scoopStops(main, light, material))),
    ...lights.flatMap((term) => bevels(padding, term, light, material)).toReversed(),
  ];
  return [
    { kind: 'shadow', shape: border, layers: outer, clipOut: false, clip: null, covered: border },
    { kind: 'body', layers, clip: null, covered: null },
    ridges(padding, travel, main, light, material),
    ...line(padding, orientation, light, material),
  ];
}

function paintStrips(
  container: Shape,
  dial: StripsDial,
  capLength: number,
  light: LightField,
  material: SliderMaterial
) {
  const lengths: number[] = [];
  const along = dial.orientation === 'vertical' ? container.height : container.width;
  if (dial.fill) lengths.push(dial.turn * (along - capLength + STRIPS_INSET * 2) + capLength / 2 - STRIPS_INSET);
  if (dial.meter !== null) lengths.push(dial.meter * along);
  const across = dial.orientation === 'vertical' ? container.width : container.height;
  const total = lengths.length * material.stripWidth + (lengths.length - 1) * STRIP_GAP;
  const clip = {
    ...inflate(container, STRIPS_INSET),
    radii: [FULL_ROUND, FULL_ROUND, FULL_ROUND, FULL_ROUND] as const,
  };
  const { lamp } = light;
  return lengths.flatMap((length, index): PaintOp[] => {
    if (length <= 0) return [];
    const offset = (across - total) / 2 + index * (material.stripWidth + STRIP_GAP);
    const strip: Shape =
      dial.orientation === 'vertical'
        ? box(container.x + offset, container.y + container.height - length, material.stripWidth, length)
        : box(container.x, container.y + offset, length, material.stripWidth);
    return [
      {
        kind: 'shadow',
        shape: strip,
        layers: STRIP_GLOWS.map(([blur, bloom]) => shadow([0, 0], blur, 0, withAlpha(lamp.color, bloom * lamp.glow))),
        clipOut: false,
        clip,
        covered: null,
      },
      {
        kind: 'body',
        layers: [
          fill(
            strip,
            linear(STRIP_ANGLE[dial.orientation], strip, stops([0, opaque(lamp.color)], [1, opaque(lamp.core)]))
          ),
        ],
        clip,
        covered: null,
      },
    ];
  });
}

function paintTick(marks: readonly Shape[], rank: 'major' | 'minor', ink: Rgb, material: SliderMaterial): PaintOp[] {
  const opacity = material.tickOpacity * (rank === 'minor' ? MINOR_TICK_OPACITY : 1);
  if (marks.length === 0) return [];
  return [
    {
      kind: 'body',
      layers: marks.map((mark) => fill(mark, solid(withAlpha(ink, opacity)))),
      clip: null,
      covered: null,
    },
  ];
}

function scoopStops(main: LocalLight, light: LightField, material: SliderMaterial) {
  const hi = Math.min(1, material.scoop * light.highlight);
  const lo = Math.min(1, material.scoop * light.shadow.strength);
  return stops(
    ...SCOOP.map(([at, tone, alpha]): [number, Rgba] => [
      at,
      tone === 'hi' ? withAlpha(main.color, hi * alpha) : withAlpha(light.shadow.color, lo * alpha),
    ])
  );
}

function bevels(padding: Shape, term: LocalLight, light: LightField, material: SliderMaterial): BodyLayer[] {
  const gloss = material.edge.highlight * highlightOf(term, light);
  const bevel = material.bevel;
  return [
    shadow(term.shade, RIM_BLUR, 0, withAlpha(term.color, RIM_ALPHA * gloss)),
    shadow(scale(term.shade, bevel), bevel * BEVEL_BLUR, 0, withAlpha(term.color, BEVEL_HIGHLIGHT * gloss)),
    shadow(
      scale(term.toward, bevel),
      bevel * BEVEL_BLUR,
      0,
      withAlpha(light.shadow.color, BEVEL_SHADOW * material.edge.shadow * shadeOf(term, light))
    ),
  ].map((layer) => inset(padding, layer));
}

function ridges(
  padding: Shape,
  travel: number,
  main: LocalLight,
  light: LightField,
  material: SliderMaterial
): PaintOp {
  const area = {
    ...inflate(padding, -RIDGE_INSET),
    radii: [RIDGE_RADIUS, RIDGE_RADIUS, RIDGE_RADIUS, RIDGE_RADIUS] as const,
  };
  const shade = withAlpha(light.shadow.color, RIDGE_ALPHA * material.ridges * light.shadow.strength);
  const glint = withAlpha(main.color, RIDGE_ALPHA * material.ridges * light.highlight);
  const length = travel === TRAVEL_ANGLE.vertical ? area.height : area.width;
  const at = (px: number) => px / Math.max(1e-6, length);
  const [clear, dark, bright] = RIDGE_STOPS;
  return {
    kind: 'body',
    layers: [
      fill(
        area,
        linear(
          travel,
          area,
          stops(
            [0, TRANSPARENT],
            [at(clear), TRANSPARENT],
            [at(clear), shade],
            [at(dark), shade],
            [at(dark), glint],
            [at(bright), glint]
          ),
          true
        ),
        {
          mask: linear(
            travel,
            area,
            stops(...RIDGE_MASK.map(([position, shown]): [number, Rgba] => [position, shown ? OPAQUE : TRANSPARENT]))
          ),
        }
      ),
    ],
    clip: null,
    covered: null,
  };
}

function line(padding: Shape, orientation: Orientation, light: LightField, material: SliderMaterial): PaintOp[] {
  const shape: Shape =
    orientation === 'vertical'
      ? {
          ...box(
            padding.x + LINE_INSET,
            padding.y + padding.height / 2 - LINE_THICKNESS / 2,
            padding.width - LINE_INSET * 2,
            LINE_THICKNESS
          ),
        }
      : {
          ...box(
            padding.x + padding.width / 2 - LINE_THICKNESS / 2,
            padding.y + LINE_INSET,
            LINE_THICKNESS,
            padding.height - LINE_INSET * 2
          ),
        };
  const rounded: Shape = { ...shape, radii: [LINE_RADIUS, LINE_RADIUS, LINE_RADIUS, LINE_RADIUS] };
  return [
    {
      kind: 'shadow',
      shape: rounded,
      layers: [
        shadow([0, 0], 0, OUTLINE, withAlpha(light.shadow.color, LINE_RING_ALPHA * light.shadow.strength)),
        shadow([0, 0], LINE_BLUR, 0, withAlpha(light.shadow.color, LINE_BLUR_ALPHA * light.shadow.strength)),
      ],
      clipOut: false,
      clip: null,
      covered: rounded,
    },
    {
      kind: 'body',
      layers: [fill(rounded, solid(opaque(rgbOf(material.line))))],
      clip: null,
      covered: null,
    },
  ];
}

function box(x: number, y: number, width: number, height: number): Shape {
  return { x, y, width, height, radii: [FULL_ROUND, FULL_ROUND, FULL_ROUND, FULL_ROUND], rotation: 0 };
}

export { paintStrips, paintThumb, paintTick };
export type { StripsDial };
