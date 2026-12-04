import { parseColor, type CssBox, type Rgb } from './kit-tokens';
import type { Light, LightRigSettings } from './light-rig';

type Vector = readonly [x: number, y: number];

type Point = readonly [x: number, y: number, z: number];

type Stage = { readonly center: Vector; readonly radius: number; readonly panel: CssBox };

type FieldLight = {
  readonly angle: number;
  readonly position: Point;
  readonly width: number;
  readonly rate: number;
  readonly nearest: number;
  readonly color: Rgb;
  readonly radiance: Rgb;
};

type AmbientField = { readonly radiance: Rgb };

type ShadowField = { readonly color: Rgb; readonly depth: number; readonly occlusion: number };

type LampField = { readonly color: Rgb; readonly core: Rgb; readonly glow: number; readonly idleTint: number };

type LightField = {
  readonly eye: Point;
  readonly lights: readonly [main: FieldLight, ...rest: FieldLight[]];
  readonly ambient: AmbientField;
  readonly highlights: number;
  readonly shadows: number;
  readonly shadow: ShadowField;
  readonly lamp: LampField;
};

type LocalLight = {
  readonly toward: Vector;
  readonly shade: Vector;
  readonly angle: number;
  readonly shadeAngle: number;
  readonly slope: number;
  readonly penumbra: number;
  readonly weight: number;
  readonly color: Rgb;
};

type LocalLights = readonly [main: LocalLight, ...rest: LocalLight[]];

type Shading = { readonly direct: Rgb; readonly sheen: Rgb; readonly specular: Rgb };

type SurfaceFinish = { readonly roughness: number; readonly metal: number };

type Lobe = { readonly share: number; readonly grazing: number };

type Reach = {
  readonly offset: Point;
  readonly distance: number;
  readonly sine: number;
  readonly flat: number;
};

const EYE_HEIGHT = 1;
const ROUGHNESS_FLOOR = 0.02;
const REFLECTANCE = 0.04;
const GRAZING = 1e-4;
const SOURCE_WIDENING = 1 / 6;
const SHOULDER_KNEE = 0.8;
const SHOULDER_DESATURATION = 0.15;
const AUTHORED_LIGHT = { share: 0.6, size: 20, elevation: 45 };
const HIGHLIGHT_LUMINANCE = 0.88;
const SLOPE_LIMIT = 6;
const LOWEST_SINE = Math.sin((5 * Math.PI) / 180);
const DARKEST_LUMINANCE = 1e-4;
const LUMINANCE: Rgb = [0.2289745641, 0.6917385218, 0.0792869141];
const LAMP_CORE_WHITE = 0.6;
const HALF_TURN_DEGREES = 180;
const OVERHEAD = 1e-9;
const WHITE: Rgb = [1, 1, 1];
const DARK: Rgb = [0, 0, 0];
const STRAIGHT_UP: Point = [0, 0, 1];
const SMALLEST_LOBE = 1e-6;
const REFERENCE_SPREAD = spreadOf(AUTHORED_LIGHT.size, AUTHORED_LIGHT.elevation);

function stageOf(panel: CssBox): Stage {
  return {
    center: [panel.x + panel.width / 2, panel.y + panel.height / 2],
    radius: Math.hypot(panel.width, panel.height) / 2,
    panel: { x: panel.x, y: panel.y, width: panel.width, height: panel.height },
  };
}

function lightField(rig: LightRigSettings, stage: Stage): LightField | null {
  const colors = parseColors([rig.shadow.color, rig.lamp.color, rig.ambient.color, rig.key.color, rig.fill.color]);
  if (colors === null) return null;
  const [shadowColor, lampColor, ambientColor, keyColor, fillColor] = colors;
  const exposure = 2 ** rig.exposure;
  const key = fieldLight(rig.key, chroma(keyColor), exposure, stage);
  const fill = fieldLight(rig.fill, chroma(fillColor), exposure, stage);
  return {
    eye: [stage.center[0], stage.center[1], stage.radius * EYE_HEIGHT],
    lights: activeLights(rig, key, fill),
    ambient: { radiance: scaled(chroma(ambientColor), Math.max(0, rig.ambient.intensity) * exposure) },
    highlights: rig.highlights,
    shadows: rig.shadows,
    shadow: { color: shadowColor, depth: rig.shadow.depth, occlusion: rig.shadow.occlusion },
    lamp: {
      color: lampColor,
      core: mixOklab(lampColor, WHITE, LAMP_CORE_WHITE),
      glow: rig.lamp.glow,
      idleTint: rig.lamp.idleTint,
    },
  };
}

function lightsAt(field: LightField, anchor: Point): LocalLights {
  const [main, ...rest] = field.lights;
  const reaches = field.lights.map((light) => reachOf(light, anchor));
  const lit = luminance(field.ambient.radiance) + reaches.reduce((sum, reach) => sum + reach.flat, 0);
  const local = (light: FieldLight, reach: Reach) => localLight(light, reach, lit);
  return [local(main, reaches[0]), ...rest.map((light, index) => local(light, reaches[index + 1]))];
}

function surfaceColor(field: LightField, albedo: Rgb, finish: SurfaceFinish, point: Point): Rgb {
  const base = linearRgb(albedo);
  const metal = clampUnit(finish.metal);
  const { direct, sheen, specular } = shadingAt(field, finish.roughness, point);
  const ambient = field.ambient.radiance;
  const channel = (index: 0 | 1 | 2) =>
    base[index] * (ambient[index] + (1 - metal) * direct[index] + metal * sheen[index]) +
    field.highlights * specular[index];
  return encodeSrgb(shoulder([channel(0), channel(1), channel(2)]));
}

function shoulder(color: Rgb): Rgb {
  const peak = Math.max(color[0], color[1], color[2]);
  if (peak <= SHOULDER_KNEE) return color;
  const room = 1 - SHOULDER_KNEE;
  const compressed = 1 - (room * room) / (peak + room - SHOULDER_KNEE);
  const whiten = 1 - 1 / (SHOULDER_DESATURATION * (peak - compressed) + 1);
  const settle = (channel: number) => {
    const kept = (channel * compressed) / peak;
    return kept + (compressed - kept) * whiten;
  };
  return [settle(color[0]), settle(color[1]), settle(color[2])];
}

function shadingAt(field: LightField, roughness: number, point: Point): Shading {
  const view = unit([field.eye[0] - point[0], field.eye[1] - point[1], field.eye[2] - point[2]]);
  return field.lights.reduce<Shading>(
    (total, light) => {
      const reach = reachOf(light, point);
      const toward = unit(reach.offset);
      const facing = Math.max(0, toward[2]);
      const incoming = scaled(light.radiance, attenuation(light, reach.distance) * facing);
      const lobe = microfacetLobe(toward, view, lobeWidth(roughness, light.width, reach.distance));
      return {
        direct: added(total.direct, incoming),
        sheen: added(total.sheen, scaled(incoming, lobe.share / centreLobe(field, light, roughness))),
        specular: added(total.specular, scaled(incoming, lobe.share * fresnel(lobe.grazing))),
      };
    },
    { direct: DARK, sheen: DARK, specular: DARK }
  );
}

function centreLobe(field: LightField, light: FieldLight, roughness: number): number {
  const reach = reachOf(light, [field.eye[0], field.eye[1], 0]);
  const alpha = lobeWidth(roughness, light.width, reach.distance);
  return Math.max(SMALLEST_LOBE, microfacetLobe(unit(reach.offset), STRAIGHT_UP, alpha).share);
}

function lobeWidth(roughness: number, width: number, distance: number): number {
  return clamp(roughness * roughness + (SOURCE_WIDENING * width) / distance, ROUGHNESS_FLOOR, 1);
}

function fresnel(grazing: number): number {
  return REFLECTANCE + (1 - REFLECTANCE) * grazing;
}

function microfacetLobe(toward: Point, view: Point, alpha: number): Lobe {
  const half = unit([toward[0] + view[0], toward[1] + view[1], toward[2] + view[2]]);
  const lightCosine = Math.max(0, toward[2]);
  const viewCosine = Math.max(GRAZING, view[2]);
  const viewHalf = clampUnit(view[0] * half[0] + view[1] * half[1] + view[2] * half[2]);
  return {
    share: Math.PI * ggx(Math.max(0, half[2]), alpha) * smithVisibility(viewCosine, lightCosine, alpha),
    grazing: (1 - viewHalf) ** 5,
  };
}

function attenuation(light: FieldLight, distance: number): number {
  return 2 ** (-light.rate * Math.max(0, distance - light.nearest));
}

function towardLight(angle: number): Vector {
  const radians = (angle * Math.PI) / HALF_TURN_DEGREES;
  return [Math.sin(radians), -Math.cos(radians)];
}

function mixOklab(from: Rgb, to: Rgb, amount: number): Rgb {
  const start = p3ToOklab(from);
  const end = p3ToOklab(to);
  const mixed: Rgb = [
    start[0] + (end[0] - start[0]) * amount,
    start[1] + (end[1] - start[1]) * amount,
    start[2] + (end[2] - start[2]) * amount,
  ];
  return oklabToP3(mixed);
}

function linearRgb(color: Rgb): Rgb {
  return [srgbToLinear(color[0]), srgbToLinear(color[1]), srgbToLinear(color[2])];
}

function encodeSrgb(linear: Rgb): Rgb {
  return [clampUnit(linearToSrgb(linear[0])), clampUnit(linearToSrgb(linear[1])), clampUnit(linearToSrgb(linear[2]))];
}

function chroma(color: Rgb): Rgb {
  const linear = linearRgb(color);
  return scaled(linear, 1 / Math.max(DARKEST_LUMINANCE, luminance(linear)));
}

function activeLights(rig: LightRigSettings, key: FieldLight, fill: FieldLight): LightField['lights'] {
  if (!rig.fill.enabled) return [key];
  return rig.key.enabled ? [key, fill] : [fill];
}

function paintedColor(tint: Rgb): Rgb {
  const peak = Math.max(DARKEST_LUMINANCE, tint[0], tint[1], tint[2]);
  return encodeSrgb(scaled(tint, Math.min(HIGHLIGHT_LUMINANCE, 1 / peak)));
}

function fieldLight(light: Light, tint: Rgb, exposure: number, stage: Stage): FieldLight {
  const elevation = (light.elevation * Math.PI) / HALF_TURN_DEGREES;
  const reach = stage.radius * light.distance;
  const [x, y] = towardLight(light.angle);
  const across = reach * Math.cos(elevation);
  const position: Point = [stage.center[0] + across * x, stage.center[1] + across * y, reach * Math.sin(elevation)];
  const nearest = nearestOnPanel(position, stage.panel);
  return {
    angle: light.angle,
    position,
    width: 2 * reach * Math.tan((light.size * Math.PI) / HALF_TURN_DEGREES / 2),
    rate: light.falloff / Math.max(OVERHEAD, farthestOnPanel(position, stage.panel) - nearest),
    nearest,
    color: paintedColor(tint),
    radiance: scaled(tint, light.enabled ? Math.max(0, light.intensity) * exposure : 0),
  };
}

function nearestOnPanel(position: Point, panel: CssBox): number {
  const x = clamp(position[0], panel.x, panel.x + panel.width);
  const y = clamp(position[1], panel.y, panel.y + panel.height);
  return Math.hypot(position[0] - x, position[1] - y, position[2]);
}

function farthestOnPanel(position: Point, panel: CssBox): number {
  const x = Math.max(Math.abs(position[0] - panel.x), Math.abs(position[0] - panel.x - panel.width));
  const y = Math.max(Math.abs(position[1] - panel.y), Math.abs(position[1] - panel.y - panel.height));
  return Math.hypot(x, y, position[2]);
}

function reachOf(light: FieldLight, anchor: Point): Reach {
  const offset: Point = [light.position[0] - anchor[0], light.position[1] - anchor[1], light.position[2] - anchor[2]];
  const distance = Math.max(OVERHEAD, Math.hypot(...offset));
  const sine = Math.max(LOWEST_SINE, offset[2] / distance);
  const flat = luminance(light.radiance) * attenuation(light, distance) * sine;
  return { offset, distance, sine, flat };
}

function localLight(light: FieldLight, reach: Reach, lit: number): LocalLight {
  const toward = horizontalDirection(reach.offset) ?? towardLight(light.angle);
  const angle = clockAngle(toward);
  const cosine = Math.sqrt(1 - reach.sine * reach.sine);
  return {
    toward,
    shade: [-toward[0], -toward[1]],
    angle,
    shadeAngle: angle + HALF_TURN_DEGREES,
    slope: Math.min(SLOPE_LIMIT, cosine / reach.sine),
    penumbra: light.width / reach.distance / reach.sine / REFERENCE_SPREAD,
    weight: lit > 0 ? reach.flat / lit / AUTHORED_LIGHT.share : 0,
    color: light.color,
  };
}

function spreadOf(size: number, elevation: number): number {
  const radians = Math.PI / HALF_TURN_DEGREES;
  return (2 * Math.tan((size * radians) / 2)) / Math.sin(elevation * radians);
}

function luminance(color: Rgb): number {
  return LUMINANCE[0] * color[0] + LUMINANCE[1] * color[1] + LUMINANCE[2] * color[2];
}

function ggx(facing: number, alpha: number): number {
  const squared = alpha * alpha;
  const spread = facing * facing * (squared - 1) + 1;
  return squared / (Math.PI * spread * spread);
}

function smithVisibility(viewCosine: number, lightCosine: number, alpha: number): number {
  const squared = alpha * alpha;
  const alongView = lightCosine * Math.sqrt(viewCosine * viewCosine * (1 - squared) + squared);
  const alongLight = viewCosine * Math.sqrt(lightCosine * lightCosine * (1 - squared) + squared);
  return 0.5 / (alongView + alongLight);
}

function unit(vector: Point): Point {
  const length = Math.max(OVERHEAD, Math.hypot(...vector));
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function horizontalDirection(offset: Point): Vector | null {
  const length = Math.hypot(offset[0], offset[1]);
  return length > OVERHEAD ? [offset[0] / length, offset[1] / length] : null;
}

function clockAngle(toward: Vector): number {
  return (Math.atan2(toward[0], -toward[1]) * HALF_TURN_DEGREES) / Math.PI;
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

function scaled(color: Rgb, by: number): Rgb {
  return [color[0] * by, color[1] * by, color[2] * by];
}

function added(first: Rgb, second: Rgb): Rgb {
  return [first[0] + second[0], first[1] + second[1], first[2] + second[2]];
}

function p3ToOklab(color: Rgb): Rgb {
  const [r, g, b] = linearRgb(color);
  const l = Math.cbrt(0.4813798528 * r + 0.462118371 * g + 0.05650177624 * b);
  const m = Math.cbrt(0.2288319418 * r + 0.6532168194 * g + 0.1179512388 * b);
  const s = Math.cbrt(0.08394575233 * r + 0.224165271 * g + 0.6918889767 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToP3([lightness, a, b]: Rgb): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return encodeSrgb([
    3.127768971 * l - 2.257135762 * m + 0.1293667912 * s,
    -1.091009018 * l + 2.41333171 * m - 0.3223226918 * s,
    -0.02601080196 * l - 0.5080413317 * m + 1.534052134 * s,
  ]);
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function clampUnit(value: number): number {
  return clamp(value, 0, 1);
}

export {
  GRAZING,
  lightField,
  lightsAt,
  linearRgb,
  mixOklab,
  REFLECTANCE,
  ROUGHNESS_FLOOR,
  SHOULDER_DESATURATION,
  SHOULDER_KNEE,
  SOURCE_WIDENING,
  stageOf,
  surfaceColor,
  towardLight,
};
export type {
  AmbientField,
  FieldLight,
  LampField,
  LightField,
  LocalLight,
  LocalLights,
  Point,
  ShadowField,
  Stage,
  SurfaceFinish,
  Vector,
};
