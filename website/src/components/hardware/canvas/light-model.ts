import { parseColor, type CssBox, type Rgb } from './kit-tokens';
import type { Light, LightRigSettings } from './light-rig';

type Vector = readonly [x: number, y: number];

type Point = readonly [x: number, y: number, z: number];

type Stage = { readonly center: Vector; readonly radius: number; readonly panel: CssBox };

type FieldLight = {
  readonly angle: number;
  readonly position: Point;
  readonly size: number;
  readonly falloff: number;
  readonly shadow: number;
  readonly direct: number;
  readonly color: Rgb;
  readonly radiance: Rgb;
  readonly nearest: number;
};

type AmbientField = { readonly share: number; readonly radiance: Rgb };

type ShadowField = {
  readonly color: Rgb;
  readonly strength: number;
  readonly penumbra: number;
  readonly reach: number;
};

type ContactField = { readonly strength: number; readonly size: number };

type LampField = { readonly color: Rgb; readonly core: Rgb; readonly glow: number; readonly idleTint: number };

type LightField = {
  readonly stage: Stage;
  readonly eye: Point;
  readonly lights: readonly [key: FieldLight, ...fill: FieldLight[]];
  readonly ambient: AmbientField;
  readonly shadow: ShadowField;
  readonly contact: ContactField;
  readonly highlight: number;
  readonly lamp: LampField;
};

type LocalLight = {
  readonly toward: Vector;
  readonly shade: Vector;
  readonly angle: number;
  readonly shadeAngle: number;
  readonly slope: number;
  readonly penumbra: number;
  readonly gloss: number;
  readonly darkness: number;
  readonly color: Rgb;
};

type LocalLights = readonly [key: LocalLight, ...fill: LocalLight[]];

type Shading = { readonly irradiance: Rgb; readonly specular: Rgb };

type Reach = {
  readonly offset: Point;
  readonly distance: number;
  readonly sine: number;
  readonly gloss: number;
  readonly direct: number;
};

const EYE_HEIGHT = 3.4;
const ROUGHNESS = 0.06;
const ROUGHNESS_FLOOR = 0.02;
const SIZE_ROUGHNESS = 0.5;
const SHOULDER_KNEE = 0.8;
const REFERENCE_SPREAD = 0.04714;
const SLOPE_LIMIT = 4;
const LOWEST_SINE = Math.sin((5 * Math.PI) / 180);
const LAMP_CORE_WHITE = 0.6;
const HALF_TURN_DEGREES = 180;
const OVERHEAD = 1e-9;
const WHITE: Rgb = [1, 1, 1];
const DARK: Rgb = [0, 0, 0];

function stageOf(panel: CssBox): Stage {
  return {
    center: [panel.x + panel.width / 2, panel.y + panel.height / 2],
    radius: Math.hypot(panel.width, panel.height) / 2,
    panel,
  };
}

function lightField(rig: LightRigSettings, stage: Stage): LightField | null {
  const colors = parseColors([rig.shadow.color, rig.lamp.color, rig.ambient.color, rig.key.color, rig.fill.color]);
  if (colors === null) return null;
  const [shadowColor, lampColor, ambientColor, keyColor, fillColor] = colors;
  const share = clampUnit(rig.ambient.intensity);
  const key = fieldLight(rig.key, keyColor, 1 - share, stage);
  return {
    stage,
    eye: [stage.center[0], stage.center[1], stage.radius * EYE_HEIGHT],
    lights: rig.fill.enabled ? [key, fieldLight(rig.fill, fillColor, 1 - share, stage)] : [key],
    ambient: { share, radiance: scaled(linearRgb(ambientColor), share) },
    shadow: {
      color: shadowColor,
      strength: rig.shadow.strength,
      penumbra: rig.shadow.penumbra,
      reach: rig.shadow.reach,
    },
    contact: { strength: rig.contact.strength, size: rig.contact.size },
    highlight: rig.highlight,
    lamp: {
      color: lampColor,
      core: mixOklab(lampColor, WHITE, LAMP_CORE_WHITE),
      glow: rig.lamp.glow,
      idleTint: rig.lamp.idleTint,
    },
  };
}

function lightsAt(field: LightField, anchor: Point): LocalLights {
  const [key, ...fill] = field.lights;
  const radius = field.stage.radius;
  const reaches = field.lights.map((light) => reachOf(light, anchor, radius));
  const lit = field.ambient.share + reaches.reduce((sum, reach) => sum + reach.direct, 0);
  const local = (light: FieldLight, reach: Reach) => localLight(light, reach, lit);
  return [local(key, reaches[0]), ...fill.map((light, index) => local(light, reaches[index + 1]))];
}

function surfaceColor(field: LightField, albedo: Rgb, gloss: number, point: Point): Rgb {
  const { irradiance, specular } = shadingAt(field, point);
  const [red, green, blue] = linearRgb(albedo);
  return encodeSrgb([
    shoulder(red * irradiance[0] + specular[0] * gloss),
    shoulder(green * irradiance[1] + specular[1] * gloss),
    shoulder(blue * irradiance[2] + specular[2] * gloss),
  ]);
}

function shoulder(channel: number): number {
  if (channel <= SHOULDER_KNEE) return channel;
  const room = 1 - SHOULDER_KNEE;
  return SHOULDER_KNEE + room * (1 - Math.exp((SHOULDER_KNEE - channel) / room));
}

function shadingAt(field: LightField, point: Point): Shading {
  const view = unit([field.eye[0] - point[0], field.eye[1] - point[1], field.eye[2] - point[2]]);
  return field.lights.reduce<Shading>(
    (total, light) => {
      const reach = reachOf(light, point, field.stage.radius);
      const toward = unit(reach.offset);
      const facing = Math.max(0, toward[2]);
      const incoming = scaled(light.radiance, attenuation(light, reach.distance, field.stage.radius) * facing);
      const half = unit([toward[0] + view[0], toward[1] + view[1], toward[2] + view[2]]);
      const roughness = clamp(ROUGHNESS + (SIZE_ROUGHNESS * light.size) / reach.distance, ROUGHNESS_FLOOR, 1);
      return {
        irradiance: added(total.irradiance, incoming),
        specular: added(total.specular, scaled(incoming, ggx(Math.max(0, half[2]), roughness))),
      };
    },
    { irradiance: field.ambient.radiance, specular: DARK }
  );
}

function attenuation(light: FieldLight, distance: number, radius: number): number {
  return Math.exp((-light.falloff * Math.max(0, distance - light.nearest)) / radius);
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

function linearRgb(color: Rgb): Rgb {
  return [srgbToLinear(color[0]), srgbToLinear(color[1]), srgbToLinear(color[2])];
}

function encodeSrgb(linear: Rgb): Rgb {
  return [clampUnit(linearToSrgb(linear[0])), clampUnit(linearToSrgb(linear[1])), clampUnit(linearToSrgb(linear[2]))];
}

function fieldLight(light: Light, color: Rgb, directShare: number, stage: Stage): FieldLight {
  const { center, radius, panel } = stage;
  const elevation = (light.elevation * Math.PI) / HALF_TURN_DEGREES;
  const reach = radius * light.distance;
  const [x, y] = towardLight(light.angle);
  const across = reach * Math.cos(elevation);
  const position: Point = [center[0] + across * x, center[1] + across * y, reach * Math.sin(elevation)];
  const direct = light.enabled ? directShare * light.intensity : 0;
  return {
    angle: light.angle,
    position,
    size: light.size * radius,
    falloff: light.falloff,
    shadow: light.shadow,
    direct,
    color,
    radiance: scaled(linearRgb(color), direct),
    nearest: nearestOnPanel(position, panel),
  };
}

function nearestOnPanel(position: Point, panel: CssBox): number {
  const x = clamp(position[0], panel.x, panel.x + panel.width);
  const y = clamp(position[1], panel.y, panel.y + panel.height);
  return Math.hypot(position[0] - x, position[1] - y, position[2]);
}

function reachOf(light: FieldLight, anchor: Point, radius: number): Reach {
  const offset: Point = [light.position[0] - anchor[0], light.position[1] - anchor[1], light.position[2] - anchor[2]];
  const distance = Math.max(OVERHEAD, Math.hypot(...offset));
  const sine = Math.max(LOWEST_SINE, offset[2] / distance);
  const gloss = light.direct * attenuation(light, distance, radius);
  return { offset, distance, sine, gloss, direct: gloss * sine };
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
    penumbra: light.size / reach.distance / reach.sine / REFERENCE_SPREAD,
    gloss: reach.gloss,
    darkness: lit > 0 ? (light.shadow * reach.direct) / lit : 0,
    color: light.color,
  };
}

function ggx(facing: number, roughness: number): number {
  const squared = roughness * roughness;
  const spread = facing * facing * (squared - 1) + 1;
  return squared / (Math.PI * spread * spread);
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

function srgbToOklab(color: Rgb): Rgb {
  const [r, g, b] = linearRgb(color);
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
  return encodeSrgb([
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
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
  lightField,
  lightsAt,
  linearRgb,
  mixOklab,
  ROUGHNESS,
  ROUGHNESS_FLOOR,
  SHOULDER_KNEE,
  SIZE_ROUGHNESS,
  stageOf,
  surfaceColor,
  towardLight,
};
export type {
  AmbientField,
  ContactField,
  FieldLight,
  LampField,
  LightField,
  LocalLight,
  LocalLights,
  Point,
  ShadowField,
  Stage,
  Vector,
};
