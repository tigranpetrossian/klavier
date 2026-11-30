import type { Vector, LightField } from '../light-model';
import type { LampMaterial } from '../materials';
import type { PaintOp, Shape } from '../paint-ops';
import {
  at,
  fill,
  highlightOf,
  inflate,
  inset,
  lightsOn,
  mix,
  opaque,
  radial,
  rgbOf,
  scale,
  shadeOf,
  shadow,
  stops,
  withAlpha,
} from './paint-helpers';

const BEZEL_HIGHLIGHT = 0.2;
const BEZEL_SHADOW = 0.26;
const CORE_INSET = 0.5;
const CORE_BLUR = 0.4;
const CORE_REACH = 0.18;
const CORE_FADE = 0.65;
const BLOOM: readonly Bloom[] = [
  { blur: 2, spread: 0, alpha: 0.85 },
  { blur: 6, spread: 1, alpha: 0.85 },
  { blur: 14, spread: 2, alpha: 0.45 },
  { blur: 32, spread: 6, alpha: 0.2 },
];

type Bloom = { readonly blur: number; readonly spread: number; readonly alpha: number };

function paintLamp(box: Shape, light: LightField, material: LampMaterial, glow: number): PaintOp[] {
  const [main] = lightsOn(light, box);
  const { lamp } = light;
  const housing = mix(rgbOf(material.housing), lamp.color, lamp.idleTint);
  const shade = light.shadow.color;
  const ops: PaintOp[] = [
    {
      kind: 'shadow',
      shape: box,
      layers: [
        shadow(main.shade, 1, 0, withAlpha(main.color, BEZEL_HIGHLIGHT * highlightOf(main, light))),
        shadow(main.toward, 1, 0, withAlpha(shade, BEZEL_SHADOW * shadeOf(main, light))),
      ],
      clipOut: false,
      clip: null,
      covered: box,
    },
    {
      kind: 'body',
      layers: [
        fill(box, { kind: 'solid', color: opaque(housing) }),
        inset(box, shadow(main.shade, 1, 0, withAlpha(shade, BEZEL_SHADOW * shadeOf(main, light)))),
        inset(box, shadow([0, 0], 1, 1, withAlpha(shade, BEZEL_SHADOW * light.shadow.occlusion))),
      ],
      clip: null,
      covered: null,
    },
  ];
  if (glow <= 0) return ops;
  const core = inflate(box, -CORE_INSET);
  const center: Vector = [0.5 + main.toward[0] * CORE_REACH, 0.5 + main.toward[1] * CORE_REACH];
  ops.push(
    {
      kind: 'body',
      layers: [
        fill(
          { ...core, radii: box.radii },
          radial(
            at(core, center),
            farthestCorner(core, center),
            stops([0, opaque(lamp.core)], [CORE_FADE, opaque(lamp.color)])
          ),
          { blur: CORE_BLUR, opacity: glow }
        ),
      ],
      clip: null,
      covered: null,
    },
    {
      kind: 'shadow',
      shape: box,
      layers: BLOOM.map((layer) =>
        shadow([0, 0], layer.blur, layer.spread, withAlpha(lamp.color, layer.alpha * lamp.glow * glow))
      ),
      clipOut: true,
      clip: null,
      covered: null,
    }
  );
  return ops;
}

function farthestCorner(box: Shape, center: Vector): Vector {
  const cx = box.width * center[0];
  const cy = box.height * center[1];
  const closest = [Math.min(cx, box.width - cx), Math.min(cy, box.height - cy)];
  const far = [Math.max(cx, box.width - cx), Math.max(cy, box.height - cy)];
  const ratio = closest[1] > 0 ? closest[0] / closest[1] : 1;
  const ry = Math.sqrt((far[0] / ratio) ** 2 + far[1] ** 2);
  return scale([ratio, 1], ry);
}

export { paintLamp };
