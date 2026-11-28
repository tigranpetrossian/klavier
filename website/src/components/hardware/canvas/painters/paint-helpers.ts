import { parseColor, type CssBox, type Rgb, type Rgba } from '../kit-tokens';
import { mixOklab, type LightField, type LightTerm, type Vector } from '../light-model';
import type { BodyLayer, GradientStop, Paint, ShadowLayer, Shape } from '../paint-ops';

type Stop = readonly [at: number, color: Rgba];

const TRANSPARENT: Rgba = [0, 0, 0, 0];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [1, 1, 1];
const UNREADABLE: Rgb = [0, 0, 0];

const parsedColors = new Map<string, Rgb>();

function rgbOf(text: string): Rgb {
  const cached = parsedColors.get(text);
  if (cached !== undefined) return cached;
  const parsed = parseColor(text);
  const rgb: Rgb = parsed === null ? UNREADABLE : [parsed[0], parsed[1], parsed[2]];
  parsedColors.set(text, rgb);
  return rgb;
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

function inset(area: Shape, layer: ShadowLayer): BodyLayer {
  return { kind: 'inset', area, shadow: layer };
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

function ambientLift(area: Shape, light: LightField): BodyLayer[] {
  if (light.ambient === null) return [];
  const [red, green, blue] = light.ambient.lift;
  return [fill(area, solid([Math.min(1, red), Math.min(1, green), Math.min(1, blue), 1]), { blend: 'screen' })];
}

function ambientOcclusion(light: LightField, blur: number, spread: number): ShadowLayer[] {
  if (light.ambient === null) return [];
  return [shadow([0, 0], blur, spread, withAlpha(light.shadowColor, light.ambient.occlusion))];
}

function shadowShare(term: LightTerm, light: LightField): number {
  return term.share * light.shadowStrength;
}

function highlightShare(term: LightTerm, light: LightField): number {
  return term.intensity * light.highlightStrength;
}

export {
  ambientLift,
  ambientOcclusion,
  at,
  BLACK,
  conic,
  fill,
  highlightShare,
  inflate,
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
};
export type { Stop };
