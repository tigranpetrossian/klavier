import type { Rgba } from '../kit-tokens';
import type { LightField } from '../light-model';
import type { KeyBayMaterial, RecessMaterial, ScreenMaterial, SelectorMaterial, ShadowResponse } from '../materials';
import type { BodyLayer, GradientStop, PaintOp, Shape } from '../paint-ops';
import {
  at,
  BLACK,
  dropShadows,
  fill,
  highlightOf,
  inset,
  lightsOn,
  linear,
  opaque,
  radial,
  rgbOf,
  scale,
  shadeOf,
  shadow,
  solid,
  stops,
  TRANSPARENT,
  WHITE,
  withAlpha,
  type Drop,
} from './paint-helpers';

type LiftedPart =
  { readonly kind: 'glass'; readonly grid: boolean } | { readonly kind: 'popup' } | { readonly kind: 'key-bay' };

type LiftedScene = {
  readonly light: LightField;
  readonly screen: ScreenMaterial;
  readonly recess: RecessMaterial;
  readonly selector: SelectorMaterial;
  readonly keyBay: KeyBayMaterial;
};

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
const POPUP_CAST_DROPS: readonly Drop[] = [
  { distance: 10, blur: 18, alpha: 0.4 },
  { distance: 24, blur: 44, alpha: 0.35 },
];
const POPUP_RESPONSE: ShadowResponse = { strength: 1, penumbra: 1, reach: 1 };

function paintLifted(box: Shape, part: LiftedPart, scene: LiftedScene): PaintOp[] {
  switch (part.kind) {
    case 'glass':
      return glassOverlay(box, part.grid, scene);
    case 'popup':
      return popup(box, scene);
    case 'key-bay':
      return keyBayOverlay(box, scene);
  }
}

function keyBayOverlay(box: Shape, { light, recess, keyBay }: LiftedScene): PaintOp[] {
  const [main] = lightsOn(light, box);
  const shaded = Math.min(1, recess.shadow * keyBay.recess.shadow * shadeOf(main, light));
  const { wall } = keyBay;
  const layers: BodyLayer[] = [
    inset(box, shadow(main.shade, wall.edgeBlur, 0, withAlpha(BLACK, Math.min(1, shaded * wall.edge)))),
    inset(
      box,
      shadow(scale(main.shade, wall.reach), wall.reach * 2, 0, withAlpha(BLACK, Math.min(1, shaded * wall.cast)))
    ),
  ];
  return [{ kind: 'body', layers, clip: null, covered: null }];
}

function glassOverlay(box: Shape, grid: boolean, { light, screen, recess }: LiftedScene): PaintOp[] {
  const [main] = lightsOn(light, box);
  const gloss = screen.gloss * highlightOf(main, light);
  const shaded = Math.min(1, recess.shadow * screen.bezel.shadow * shadeOf(main, light));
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
    inset(box, shadow(main.toward, RIM_LIGHT_BLUR, 0, withAlpha(WHITE, RIM_LIGHT_ALPHA * highlightOf(main, light)))),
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
  return [{ kind: 'body', layers, clip: null, covered: null }];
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

function popup(box: Shape, { light, screen, selector }: LiftedScene): PaintOp[] {
  const lights = lightsOn(light, box);
  const [main] = lights;
  return [
    {
      kind: 'shadow',
      shape: box,
      layers: [
        shadow([0, 0], 0, POPUP_EDGE, withAlpha(BLACK, POPUP_EDGE_ALPHA)),
        ...dropShadows(POPUP_CAST_DROPS, lights, light, {
          height: 1,
          response: POPUP_RESPONSE,
          contact: selector.menuContact,
          spread: 0,
          color: BLACK,
        }),
      ],
      clipOut: false,
      clip: null,
      covered: box,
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
      covered: null,
    },
  ];
}

export { paintLifted };
export type { LiftedPart, LiftedScene };
