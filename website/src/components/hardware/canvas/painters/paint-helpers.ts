import { parseColor, type CssBox, type Rgb, type Rgba } from '../kit-tokens';
import { lightsAt, mixOklab, type LightField, type LocalLight, type LocalLights, type Vector } from '../light-model';
import type { ContactShadow, ShadowResponse } from '../materials';
import type { BodyLayer, GradientStop, Paint, ShadowLayer, Shape, Texture } from '../paint-ops';

type Stop = readonly [at: number, color: Rgba];

type Drop = { readonly distance: number; readonly blur: number; readonly alpha: number };

type Lift = {
  readonly height: number;
  readonly response: ShadowResponse;
  readonly contact: ContactShadow;
  readonly spread: number;
  readonly color: Rgb;
};

type Finish = { readonly roughness: number; readonly dome: number };

const TRANSPARENT: Rgba = [0, 0, 0, 0];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [1, 1, 1];
const UNREADABLE: Rgb = [0, 0, 0];
const UNREADABLE_RGBA: Rgba = [0, 0, 0, 1];

const parsedColors = new Map<string, Rgb>();
const parsedTranslucentColors = new Map<string, Rgba>();

function rgbOf(text: string): Rgb {
  const cached = parsedColors.get(text);
  if (cached !== undefined) return cached;
  const parsed = parseColor(text);
  const rgb: Rgb = parsed === null ? UNREADABLE : [parsed[0], parsed[1], parsed[2]];
  parsedColors.set(text, rgb);
  return rgb;
}

function rgbaOf(text: string): Rgba {
  const cached = parsedTranslucentColors.get(text);
  if (cached !== undefined) return cached;
  const rgba = parseColor(text) ?? UNREADABLE_RGBA;
  parsedTranslucentColors.set(text, rgba);
  return rgba;
}

function withAlpha(color: Rgb, alpha: number): Rgba {
  return [color[0], color[1], color[2], Math.min(1, Math.max(0, alpha))];
}

function opaque(color: Rgb): Rgba {
  return withAlpha(color, 1);
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return mixOklab(from, to, amount);
}

function scale(vector: Vector, by: number): Vector {
  return [vector[0] * by, vector[1] * by];
}

function shadow(offset: Vector, blur: number, spread: number, color: Rgba): ShadowLayer {
  return { offset, blur, spread, color };
}

function stops(...list: readonly Stop[]): GradientStop[] {
  return list.map(([at, color]) => ({ at, color }));
}

function fill(area: Shape, paint: Paint, options: Partial<Omit<BodyLayer & { kind: 'fill' }, 'kind'>> = {}): BodyLayer {
  return { kind: 'fill', area, paint, mask: null, blend: 'normal', opacity: 1, blur: 0, ...options };
}

function solid(color: Rgba): Paint {
  return { kind: 'solid', color };
}

function linear(angle: number, frame: CssBox, list: readonly GradientStop[], repeating = false): Paint {
  return { kind: 'linear', angle, frame, stops: list, repeating };
}

function radial(center: Vector, radius: Vector, list: readonly GradientStop[]): Paint {
  return { kind: 'radial', center, radius, stops: list, repeating: false };
}

function conic(center: Vector, from: number, list: readonly GradientStop[], repeating = false): Paint {
  return { kind: 'conic', center, from, stops: list, repeating };
}

function lit(albedo: Rgb, finish: Finish, frame: CssBox, texture: Texture | null = null): Paint {
  return {
    kind: 'lit',
    albedo: opaque(albedo),
    roughness: finish.roughness,
    metal: 0,
    dome: finish.dome,
    height: 0,
    frame,
    texture,
  };
}

function inset(area: Shape, layer: ShadowLayer, mask: Paint | null = null): BodyLayer {
  return { kind: 'inset', area, shadow: layer, mask };
}

function at(box: CssBox, fraction: Vector): Vector {
  return [box.x + box.width * fraction[0], box.y + box.height * fraction[1]];
}

function inflate(shape: Shape, by: number): Shape {
  return {
    ...shape,
    x: shape.x - by,
    y: shape.y - by,
    width: Math.max(0, shape.width + by * 2),
    height: Math.max(0, shape.height + by * 2),
    radii: [
      Math.max(0, shape.radii[0] + by),
      Math.max(0, shape.radii[1] + by),
      Math.max(0, shape.radii[2] + by),
      Math.max(0, shape.radii[3] + by),
    ],
  };
}

function lightsOn(field: LightField, box: CssBox): LocalLights {
  return lightsAt(field, [box.x + box.width / 2, box.y + box.height / 2, 0]);
}

function highlightOf(light: LocalLight, field: LightField): number {
  return light.weight * field.highlights;
}

function shadeOf(light: LocalLight, field: LightField): number {
  return light.weight * field.shadows;
}

function dropShadows(cast: readonly Drop[], lights: LocalLights, field: LightField, lift: Lift): ShadowLayer[] {
  const [key] = lights;
  const { response, contact, spread, color } = lift;
  const height = lift.height * field.shadow.depth;
  const [red, green, blue, alpha] = rgbaOf(contact.color);
  return [
    shadow(
      scale(key.shade, contact.distance * height * key.slope),
      contact.blur * height,
      spread,
      withAlpha([red, green, blue], alpha * field.shadow.occlusion)
    ),
    ...lights.flatMap((light) =>
      cast.map((layer) =>
        shadow(
          scale(light.shade, layer.distance * height * light.slope),
          layer.blur * height * response.penumbra * light.penumbra,
          spread,
          withAlpha(color, layer.alpha * response.strength * shadeOf(light, field))
        )
      )
    ),
  ];
}

export {
  at,
  BLACK,
  conic,
  dropShadows,
  fill,
  highlightOf,
  inflate,
  inset,
  linear,
  lightsOn,
  lit,
  mix,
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
};
export type { Drop, Finish, Lift, Stop };
