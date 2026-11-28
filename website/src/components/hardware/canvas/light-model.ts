import { parseColor, type Rgb } from './kit-tokens';
import type { LightRig } from './light-rig';

type Vector = readonly [x: number, y: number];

type LightTerm = {
  readonly angle: number;
  readonly intensity: number;
  readonly toward: Vector;
  readonly shade: Vector;
  readonly shadeAngle: number;
  readonly elevation: number;
  readonly share: number;
  readonly color: Rgb;
};

type AmbientTerm = { readonly lift: Rgb; readonly occlusion: number };

type LampField = { readonly color: Rgb; readonly core: Rgb; readonly glow: number; readonly idleTint: number };

type LightField = {
  readonly terms: readonly [main: LightTerm, ...extra: LightTerm[]];
  readonly ambient: AmbientTerm | null;
  readonly shadowColor: Rgb;
  readonly shadowStrength: number;
  readonly highlightStrength: number;
  readonly sheen: number;
  readonly lamp: LampField;
};

const LAMP_CORE_WHITE = 0.6;
const HALF_TURN_DEGREES = 180;
const WHITE: Rgb = [1, 1, 1];

function lightField(rig: LightRig): LightField | null {
  const [main, ...extra] = rig.lights;
  const total =
    rig.lights.reduce((sum, light) => sum + Math.max(0, light.intensity), 0) + Math.max(0, rig.ambient.intensity);
  const colors = parseColors([
    rig.shadow.color,
    rig.lamp.color,
    rig.ambient.color,
    ...rig.lights.map((light) => light.color),
  ]);
  if (colors === null) return null;
  const [shadowColor, lampColor, ambientColor, mainColor, ...extraColors] = colors;
  const term = (light: LightRig['lights'][number], color: Rgb) => lightTerm(light, color, total);
  return {
    terms: [term(main, mainColor), ...extra.map((light, index) => term(light, extraColors[index]))],
    ambient: ambientTerm(rig.ambient.intensity, rig.ambient.occlusion, ambientColor),
    shadowColor,
    shadowStrength: rig.shadow.strength,
    highlightStrength: rig.highlight,
    sheen: rig.sheen,
    lamp: {
      color: lampColor,
      core: mixOklab(lampColor, WHITE, LAMP_CORE_WHITE),
      glow: rig.lamp.glow,
      idleTint: rig.lamp.idleTint,
    },
  };
}

function towardLight(angle: number): Vector {
  const radians = (angle * Math.PI) / HALF_TURN_DEGREES;
  return [Math.sin(radians), -Math.cos(radians)];
}

function mixOklab(from: Rgb, to: Rgb, amount: number): Rgb {
  const start = srgbToOklab(from);
  const end = srgbToOklab(to);
  const mixed: Rgb = [
    start[0] + (end[0] - start[0]) * amount,
    start[1] + (end[1] - start[1]) * amount,
    start[2] + (end[2] - start[2]) * amount,
  ];
  return oklabToSrgb(mixed);
}

function lightTerm(light: LightRig['lights'][number], color: Rgb, total: number): LightTerm {
  const toward = towardLight(light.angle);
  return {
    angle: light.angle,
    intensity: light.intensity,
    toward,
    shade: [-toward[0], -toward[1]],
    shadeAngle: light.angle + HALF_TURN_DEGREES,
    elevation: light.elevation,
    share: total > 0 ? Math.max(0, light.intensity) / total : 0,
    color,
  };
}

function ambientTerm(intensity: number, occlusion: number, color: Rgb): AmbientTerm | null {
  if (intensity <= 0) return null;
  return { lift: [color[0] * intensity, color[1] * intensity, color[2] * intensity], occlusion: occlusion * intensity };
}

function parseColors(texts: readonly string[]): Rgb[] | null {
  const colors: Rgb[] = [];
  for (const text of texts) {
    const color = parseColor(text);
    if (color === null) return null;
    colors.push([color[0], color[1], color[2]]);
  }
  return colors;
}

function srgbToOklab(color: Rgb): Rgb {
  const [r, g, b] = color.map(srgbToLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToSrgb([lightness, a, b]: Rgb): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const [red, green, blue] = linear.map((channel) => clampUnit(linearToSrgb(channel)));
  return [red, green, blue];
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export { lightField, mixOklab, towardLight };
export type { AmbientTerm, LampField, LightField, LightTerm, Vector };
