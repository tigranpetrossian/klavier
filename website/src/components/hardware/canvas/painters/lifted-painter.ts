import type { Rgba } from '../kit-tokens';
import type { LightField } from '../light-model';
import type { RecessMaterial, ScreenMaterial } from '../materials';
import type { BodyLayer, GradientStop, PaintOp, Shape } from '../paint-ops';
import {
  at,
  BLACK,
  fill,
  inset,
  linear,
  opaque,
  radial,
  rgbOf,
  scale,
  shadow,
  solid,
  stops,
  TRANSPARENT,
  WHITE,
  withAlpha,
} from './paint-helpers';

type LiftedPart = { readonly kind: 'glass'; readonly grid: boolean } | { readonly kind: 'popup' };

type LiftedScene = { readonly light: LightField; readonly screen: ScreenMaterial; readonly recess: RecessMaterial };

const GRID_LINE = 1;
const GRID_PERIOD = 3;
const GRID_ALPHA = 0.5;
const GLOSS_TILT = 14;
const GLOSS_STOPS: readonly (readonly [at: number, alpha: number])[] = [
  [0, 0.1],
  [0.36, 0.028],
];
const GLOSS_CUT = 0.364;
const GLOW_SIZE: readonly [x: number, y: number] = [0.7, 0.5];
const GLOW_REACH = 0.6;
const GLOW_ALPHA = 0.06;
const GLOW_FADE = 0.7;
const INNER_ALPHA_GAIN = 2;
const RIM_SHADOW_ALPHA = 0.8;
const RIM_LIGHT_ALPHA = 0.1;
const RIM_LIGHT_BLUR = 0.5;
const OUTLINE = 0.5;
const OUTLINE_ALPHA = 0.7;
const POPUP_LIT_SIZE: readonly [x: number, y: number] = [1.2, 1];
const POPUP_LIT_REACH: readonly [x: number, y: number] = [0.55, 0.75];
const POPUP_LIT_FADE = 0.7;
const POPUP_RIM_ALPHA = 0.1;
const POPUP_INNER_ALPHA = 0.06;
const POPUP_EDGE = 1;
const POPUP_EDGE_ALPHA = 0.7;
const POPUP_DROPS: readonly (readonly [distance: number, blur: number, alpha: number])[] = [
  [3, 4, 0.4],
  [10, 18, 0.4],
  [24, 44, 0.35],
];

function paintLifted(box: Shape, part: LiftedPart, scene: LiftedScene): PaintOp[] {
  return part.kind === 'glass' ? glassOverlay(box, part.grid, scene) : popup(box, scene);
}

function glassOverlay(box: Shape, grid: boolean, { light, screen, recess }: LiftedScene): PaintOp[] {
  const [main] = light.terms;
  const gloss = screen.gloss * light.highlightStrength;
  const shaded = Math.min(1, recess.shadow * screen.bezel.shadow * light.shadowStrength);
  const layers: BodyLayer[] = grid ? [gridLines(box, 0, screen.grid), gridLines(box, 90, screen.grid)] : [];
  layers.push(
    fill(
      box,
      radial(
        at(box, [0.5 + main.toward[0] * GLOW_REACH, 0.5 + main.toward[1] * GLOW_REACH]),
        [box.width * GLOW_SIZE[0], box.height * GLOW_SIZE[1]],
        stops([0, withAlpha(WHITE, GLOW_ALPHA * gloss)], [GLOW_FADE, TRANSPARENT])
      )
    ),
    fill(
      box,
      linear(
        main.shadeAngle - GLOSS_TILT,
        box,
        stops(...GLOSS_STOPS.map(([position, alpha]): [number, Rgba] => [position, withAlpha(WHITE, alpha * gloss)]), [
          GLOSS_CUT,
          TRANSPARENT,
        ])
      )
    ),
    inset(box, shadow([0, 0], 0, OUTLINE, withAlpha(BLACK, OUTLINE_ALPHA))),
    inset(box, shadow(main.toward, RIM_LIGHT_BLUR, 0, withAlpha(WHITE, RIM_LIGHT_ALPHA * light.highlightStrength))),
    inset(box, shadow(main.shade, 1, 0, withAlpha(BLACK, RIM_SHADOW_ALPHA))),
    inset(
      box,
      shadow(
        scale(main.shade, screen.reach),
        screen.reach * 2,
        0,
        withAlpha(BLACK, Math.min(1, shaded * INNER_ALPHA_GAIN))
      )
    )
  );
  return [{ kind: 'body', layers, clip: null }];
}

function gridLines(box: Shape, angle: number, opacity: number): BodyLayer {
  const length = angle === 0 ? box.height : box.width;
  const line = withAlpha(BLACK, GRID_ALPHA);
  const list: GradientStop[] = stops(
    [0, line],
    [GRID_LINE / length, line],
    [GRID_LINE / length, TRANSPARENT],
    [GRID_PERIOD / length, TRANSPARENT]
  );
  return fill(box, linear(angle, box, list, true), { opacity });
}

function popup(box: Shape, { light, screen }: LiftedScene): PaintOp[] {
  const [main] = light.terms;
  const drops = POPUP_DROPS.map(([distance, blur, alpha]) =>
    shadow(scale(main.shade, distance * main.elevation), blur, 0, withAlpha(BLACK, alpha * light.shadowStrength))
  );
  return [
    {
      kind: 'shadow',
      shape: box,
      layers: [shadow([0, 0], 0, POPUP_EDGE, withAlpha(BLACK, POPUP_EDGE_ALPHA)), ...drops],
      clipOut: false,
      clip: null,
    },
    {
      kind: 'body',
      layers: [
        fill(box, solid(opaque(rgbOf(screen.glass)))),
        fill(
          box,
          radial(
            at(box, [0.5 + main.toward[0] * POPUP_LIT_REACH[0], 0.5 + main.toward[1] * POPUP_LIT_REACH[1]]),
            [box.width * POPUP_LIT_SIZE[0], box.height * POPUP_LIT_SIZE[1]],
            stops([0, opaque(rgbOf(screen.glassLit))], [POPUP_LIT_FADE, TRANSPARENT])
          )
        ),
        inset(box, shadow([0, 0], 0, OUTLINE, withAlpha(WHITE, POPUP_INNER_ALPHA))),
        inset(box, shadow(main.shade, 0, 0, withAlpha(WHITE, POPUP_RIM_ALPHA))),
      ],
      clip: null,
    },
  ];
}

export { paintLifted };
export type { LiftedPart, LiftedScene };
