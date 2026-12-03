import type { CornerRadii, CssBox, Rgba } from './kit-tokens';
import { linearRgb, type LightField, type Vector } from './light-model';

type Shape = CssBox & { readonly radii: CornerRadii; readonly rotation: number };

type ShadowLayer = {
  readonly offset: Vector;
  readonly blur: number;
  readonly spread: number;
  readonly color: Rgba;
};

type GradientStop = { readonly at: number; readonly color: Rgba };

type Grain = { readonly size: number; readonly relief: number; readonly tone: number };

type Mottle = { readonly size: number; readonly amount: number };

type Rings = { readonly spacing: number; readonly width: number; readonly depth: number };

type Texture = { readonly grain: Grain; readonly mottle: Mottle; readonly rings: Rings };

type Paint =
  | { readonly kind: 'solid'; readonly color: Rgba }
  | {
      readonly kind: 'linear';
      readonly angle: number;
      readonly frame: CssBox;
      readonly stops: readonly GradientStop[];
      readonly repeating: boolean;
    }
  | {
      readonly kind: 'radial';
      readonly center: Vector;
      readonly radius: Vector;
      readonly stops: readonly GradientStop[];
      readonly repeating: boolean;
    }
  | {
      readonly kind: 'conic';
      readonly center: Vector;
      readonly from: number;
      readonly stops: readonly GradientStop[];
      readonly repeating: boolean;
    }
  | {
      readonly kind: 'lit';
      readonly albedo: Rgba;
      readonly roughness: number;
      readonly metal: number;
      readonly dome: number;
      readonly height: number;
      readonly frame: CssBox;
      readonly texture: Texture | null;
    };

type Blend = 'normal' | 'overlay' | 'screen';

type FillLayer = {
  readonly kind: 'fill';
  readonly area: Shape;
  readonly paint: Paint;
  readonly mask: Paint | null;
  readonly blend: Blend;
  readonly opacity: number;
  readonly blur: number;
};

type InsetLayer = {
  readonly kind: 'inset';
  readonly area: Shape;
  readonly shadow: ShadowLayer;
  readonly mask: Paint | null;
};

type BodyLayer = FillLayer | InsetLayer;

type StrokeGlow = { readonly blur: number; readonly color: Rgba };

type ShadowOp = {
  readonly kind: 'shadow';
  readonly shape: Shape;
  readonly layers: readonly ShadowLayer[];
  readonly clipOut: boolean;
  readonly clip: Shape | null;
  readonly covered: Shape | null;
};

type BodyOp = {
  readonly kind: 'body';
  readonly layers: readonly BodyLayer[];
  readonly clip: Shape | null;
  readonly covered: Shape | null;
};

type StrokeOp = {
  readonly kind: 'stroke';
  readonly center: Vector;
  readonly radius: number;
  readonly start: number;
  readonly sweep: number;
  readonly width: number;
  readonly dots: { readonly count: number; readonly step: number } | null;
  readonly color: Rgba;
  readonly blur: number;
  readonly glows: readonly StrokeGlow[];
  readonly clip: Shape | null;
};

type PaintOp = ShadowOp | BodyOp | StrokeOp;

type PackedOp = { readonly data: Float32Array; readonly bounds: CssBox };

const OP_KINDS: Record<PaintOp['kind'], number> = { shadow: 1, body: 2, stroke: 3 };
const LAYER_KINDS: Record<BodyLayer['kind'], number> = { fill: 1, inset: 2 };
const PAINT_KINDS: Record<Paint['kind'], number> = { solid: 0, linear: 1, radial: 2, conic: 3, lit: 4 };
const BLEND_MODES: Record<Blend, number> = { normal: 0, overlay: 1, screen: 2 };
const MAX_OP_VECTORS = 512;
const MAX_LIGHTS = 2;
const LIGHT_HEADER_VECTORS = 2;
const VECTORS_PER_LIGHT = 3;
const LIGHT_VECTORS = LIGHT_HEADER_VECTORS + MAX_LIGHTS * VECTORS_PER_LIGHT;
const MAX_STOPS = 12;
const FLOATS_PER_VECTOR = 4;
const FRAME_VECTORS = 4096;
const SHADOW_REACH_SIGMAS = 3;
const SIGMA_PER_BLUR = 0.5;
const VISIBLE_ALPHA = 0.5 / 255;
const HALF_PLANE_PEAK = 0.5;
const NO_SHAPE = 0;
const WITH_SHAPE = 1;
const UNTEXTURED: Texture = {
  grain: { size: 0, relief: 0, tone: 0 },
  mottle: { size: 0, amount: 0 },
  rings: { spacing: 0, width: 0, depth: 0 },
};

function packOps(ops: readonly PaintOp[]): PackedOp[] {
  const writer = vectorWriter(FRAME_VECTORS);
  return ops.flatMap((op) => {
    const packed = packOp(op, writer);
    return packed === null ? [] : [packed];
  });
}

function packOp(painted: PaintOp, writer: VectorWriter): PackedOp | null {
  const op = painted.kind === 'shadow' ? { ...painted, layers: visibleLayers(painted) } : painted;
  if (op.kind === 'shadow' && op.layers.length === 0) return null;
  const start = writer.length;
  writer.push(OP_KINDS[op.kind], 0, 0, 0);
  writeOptionalShape(writer, op.clip);
  writeOptionalShape(writer, op.kind === 'stroke' ? null : op.covered);
  writeOp(writer, op);
  if (writer.length - start > MAX_OP_VECTORS) {
    writer.rewind(start);
    return null;
  }
  return { data: writer.since(start), bounds: clipBounds(opBounds(op), op.clip) };
}

function packLights(field: LightField): Float32Array {
  const writer = vectorWriter(LIGHT_VECTORS);
  const lights = field.lights.slice(0, MAX_LIGHTS);
  writer.push(...field.eye, lights.length);
  writer.push(...field.ambient.radiance, field.highlights);
  for (const light of lights) {
    writer.push(...light.position, light.width);
    writer.push(...light.radiance, light.rate);
    writer.push(light.nearest, 0, 0, 0);
  }
  while (writer.length < LIGHT_VECTORS) writer.push(0, 0, 0, 0);
  return writer.since(0);
}

function opBounds(op: PaintOp): CssBox {
  if (op.kind === 'shadow') return unionBoxes(op.layers.map((layer) => shadowBounds(op.shape, layer)));
  if (op.kind === 'body') return unionBoxes(op.layers.map(layerBounds));
  const reach =
    op.radius + op.width / 2 + Math.max(op.blur, ...op.glows.map((glow) => glow.blur)) * SHADOW_REACH_SIGMAS;
  return { x: op.center[0] - reach, y: op.center[1] - reach, width: reach * 2, height: reach * 2 };
}

function writeOp(writer: VectorWriter, op: PaintOp): void {
  switch (op.kind) {
    case 'shadow':
      writer.push(op.layers.length, op.clipOut ? 1 : 0, 0, 0);
      writeShape(writer, op.shape);
      for (const layer of op.layers) writeShadow(writer, layer);
      return;
    case 'body':
      writer.push(op.layers.length, 0, 0, 0);
      for (const layer of op.layers) writeLayer(writer, layer);
      return;
    case 'stroke':
      writer.push(op.glows.length, op.dots?.count ?? 0, op.dots?.step ?? 0, 0);
      writer.push(op.center[0], op.center[1], op.radius, op.width);
      writer.push(op.start, op.sweep, op.blur, 0);
      writer.push(...premultiplied(op.color));
      for (const glow of op.glows) {
        writer.push(glow.blur, 0, 0, 0);
        writer.push(...premultiplied(glow.color));
      }
      return;
  }
}

function writeLayer(writer: VectorWriter, layer: BodyLayer): void {
  writer.push(LAYER_KINDS[layer.kind], layer.mask === null ? 0 : 1, 0, 0);
  writeShape(writer, layer.area);
  switch (layer.kind) {
    case 'fill':
      writer.push(BLEND_MODES[layer.blend], layer.opacity, layer.blur, 0);
      writePaint(writer, layer.paint);
      break;
    case 'inset':
      writeShadow(writer, layer.shadow);
      break;
  }
  if (layer.mask !== null) writePaint(writer, layer.mask);
}

function writePaint(writer: VectorWriter, paint: Paint): void {
  if (paint.kind === 'solid') {
    writer.push(PAINT_KINDS.solid, 0, 0, 0);
    writer.push(...premultiplied(paint.color));
    return;
  }
  if (paint.kind === 'lit') {
    const { albedo, frame } = paint;
    writer.push(PAINT_KINDS.lit, 0, 0, 0);
    writer.push(...linearRgb([albedo[0], albedo[1], albedo[2]]), Math.min(1, Math.max(0, albedo[3])));
    writer.push(paint.roughness, paint.dome, paint.height, paint.metal);
    writer.push(frame.x + frame.width / 2, frame.y + frame.height / 2, frame.width / 2, frame.height / 2);
    writeTexture(writer, paint.texture ?? UNTEXTURED);
    return;
  }
  const stops = paint.stops.slice(0, MAX_STOPS);
  writer.push(PAINT_KINDS[paint.kind], stops.length, paint.repeating ? 1 : 0, 0);
  if (paint.kind === 'linear') {
    const { frame } = paint;
    writer.push(frame.x + frame.width / 2, frame.y + frame.height / 2, frame.width, frame.height);
    writer.push(paint.angle, 0, 0, 0);
  } else if (paint.kind === 'radial') {
    writer.push(paint.center[0], paint.center[1], paint.radius[0], paint.radius[1]);
    writer.push(0, 0, 0, 0);
  } else {
    writer.push(paint.center[0], paint.center[1], 0, 0);
    writer.push(paint.from, 0, 0, 0);
  }
  for (const stop of stops) {
    writer.push(stop.at, 0, 0, 0);
    writer.push(...premultiplied(stop.color));
  }
}

function writeTexture(writer: VectorWriter, { grain, mottle, rings }: Texture): void {
  writer.push(Math.max(0, grain.size), grain.relief, grain.tone, 0);
  writer.push(Math.max(0, mottle.size), mottle.amount, 0, 0);
  writer.push(Math.max(0, rings.spacing), Math.max(0, rings.width), Math.max(0, rings.depth), 0);
}

function writeShape(writer: VectorWriter, shape: Shape): void {
  writer.push(shape.x + shape.width / 2, shape.y + shape.height / 2, shape.width / 2, shape.height / 2);
  writer.push(...shape.radii);
  writer.push(shape.rotation, 0, 0, 0);
}

function writeShadow(writer: VectorWriter, shadow: ShadowLayer): void {
  writer.push(shadow.offset[0], shadow.offset[1], shadow.blur, shadow.spread);
  writer.push(...premultiplied(shadow.color));
}

function writeOptionalShape(writer: VectorWriter, shape: Shape | null): void {
  writer.push(shape === null ? NO_SHAPE : WITH_SHAPE, 0, 0, 0);
  writeShape(writer, shape ?? { x: 0, y: 0, width: 0, height: 0, radii: [0, 0, 0, 0], rotation: 0 });
}

function premultiplied(color: Rgba): [number, number, number, number] {
  const alpha = Math.min(1, Math.max(0, color[3]));
  return [color[0] * alpha, color[1] * alpha, color[2] * alpha, alpha];
}

function layerBounds(layer: BodyLayer): CssBox {
  const area = rotatedBounds(layer.area);
  if (layer.kind === 'fill') return inflate(area, layer.blur * SHADOW_REACH_SIGMAS);
  return area;
}

function visibleLayers(op: ShadowOp): ShadowLayer[] {
  return op.layers.filter((layer) => layerAlpha(layer) * peakCoverage(op.shape, layer) >= VISIBLE_ALPHA);
}

function shadowBounds(shape: Shape, layer: ShadowLayer): CssBox {
  const reach = Math.max(0, layer.spread) + visibleBlurReach(shape, layer) + 1;
  const bounds = rotatedBounds(shape);
  return inflate({ ...bounds, x: bounds.x + layer.offset[0], y: bounds.y + layer.offset[1] }, reach);
}

function visibleBlurReach(shape: Shape, layer: ShadowLayer): number {
  const sigma = layer.blur * SIGMA_PER_BLUR;
  const edge = layerAlpha(layer) * Math.min(HALF_PLANE_PEAK, peakCoverage(shape, layer));
  if (sigma <= 0 || edge <= VISIBLE_ALPHA) return 0;
  return sigma * Math.min(SHADOW_REACH_SIGMAS, Math.sqrt(2 * Math.log(edge / VISIBLE_ALPHA)));
}

function peakCoverage(shape: Shape, layer: ShadowLayer): number {
  const sigma = layer.blur * SIGMA_PER_BLUR;
  const area = Math.max(0, shape.width + layer.spread * 2) * Math.max(0, shape.height + layer.spread * 2);
  if (sigma <= 0) return area > 0 ? 1 : 0;
  return Math.min(1, area / (2 * Math.PI * sigma * sigma));
}

function layerAlpha(layer: ShadowLayer): number {
  return Math.min(1, Math.max(0, layer.color[3]));
}

function rotatedBounds(shape: Shape): CssBox {
  if (shape.rotation === 0) return shape;
  const radians = (shape.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = shape.width * cos + shape.height * sin;
  const height = shape.width * sin + shape.height * cos;
  return {
    x: shape.x + (shape.width - width) / 2,
    y: shape.y + (shape.height - height) / 2,
    width,
    height,
  };
}

function clipBounds(bounds: CssBox, clip: Shape | null): CssBox {
  if (clip === null) return bounds;
  const area = rotatedBounds(clip);
  const x = Math.max(bounds.x, area.x);
  const y = Math.max(bounds.y, area.y);
  const right = Math.min(bounds.x + bounds.width, area.x + area.width);
  const bottom = Math.min(bounds.y + bounds.height, area.y + area.height);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

function unionBoxes(boxes: readonly CssBox[]): CssBox {
  if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const box of boxes) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function inflate(box: CssBox, by: number): CssBox {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 };
}

type VectorWriter = {
  readonly length: number;
  push(x: number, y?: number, z?: number, w?: number): void;
  since(start: number): Float32Array;
  rewind(start: number): void;
};

function vectorWriter(capacity: number): VectorWriter {
  let values = new Float32Array(capacity * FLOATS_PER_VECTOR);
  let used = 0;
  return {
    get length() {
      return used / FLOATS_PER_VECTOR;
    },
    push: (x, y = 0, z = 0, w = 0) => {
      if (used === values.length) values = doubled(values);
      values[used] = x;
      values[used + 1] = y;
      values[used + 2] = z;
      values[used + 3] = w;
      used += FLOATS_PER_VECTOR;
    },
    since: (start) => values.subarray(start * FLOATS_PER_VECTOR, used),
    rewind: (start) => {
      used = start * FLOATS_PER_VECTOR;
    },
  };
}

function doubled(values: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const grown = new Float32Array(values.length * 2);
  grown.set(values);
  return grown;
}

export { LIGHT_VECTORS, MAX_LIGHTS, MAX_OP_VECTORS, packLights, packOps, SIGMA_PER_BLUR, UNTEXTURED };
export type {
  Blend,
  BodyLayer,
  BodyOp,
  FillLayer,
  GradientStop,
  Grain,
  InsetLayer,
  Mottle,
  PackedOp,
  Paint,
  PaintOp,
  Rings,
  ShadowLayer,
  ShadowOp,
  Shape,
  StrokeGlow,
  StrokeOp,
  Texture,
};
