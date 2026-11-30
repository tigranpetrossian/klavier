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
      readonly gloss: number;
      readonly dome: number;
      readonly height: number;
      readonly frame: CssBox;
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

type InsetLayer = { readonly kind: 'inset'; readonly area: Shape; readonly shadow: ShadowLayer };

type GrainTile = { readonly seed: number; readonly softness: number; readonly stretch: number; readonly size: number };

type GrainLayer = {
  readonly kind: 'grain';
  readonly area: Shape;
  readonly tile: GrainTile;
  readonly origin: Vector;
  readonly amount: number;
  readonly mean: number;
  readonly contrast: number;
  readonly speckle: {
    readonly amount: number;
    readonly threshold: number;
    readonly scale: number;
    readonly offset: Vector;
  };
};

type BodyLayer = FillLayer | InsetLayer | GrainLayer;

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

type PackedOp = { readonly data: Float32Array; readonly bounds: CssBox; readonly tile: GrainTile | null };

const OP_KINDS: Record<PaintOp['kind'], number> = { shadow: 1, body: 2, stroke: 3 };
const LAYER_KINDS: Record<BodyLayer['kind'], number> = { fill: 1, inset: 2, grain: 3 };
const PAINT_KINDS: Record<Paint['kind'], number> = { solid: 0, linear: 1, radial: 2, conic: 3, lit: 4 };
const BLEND_MODES: Record<Blend, number> = { normal: 0, overlay: 1, screen: 2 };
const MAX_OP_VECTORS = 512;
const MAX_LIGHTS = 2;
const LIGHT_HEADER_VECTORS = 2;
const VECTORS_PER_LIGHT = 3;
const LIGHT_VECTORS = LIGHT_HEADER_VECTORS + MAX_LIGHTS * VECTORS_PER_LIGHT;
const MAX_STOPS = 12;
const SHADOW_REACH_SIGMAS = 3;
const NO_SHAPE = 0;
const WITH_SHAPE = 1;

function packOp(op: PaintOp): PackedOp | null {
  const writer = vectorWriter();
  writer.push(OP_KINDS[op.kind], 0, 0, 0);
  writeOptionalShape(writer, op.clip);
  writeOptionalShape(writer, op.kind === 'stroke' ? null : op.covered);
  const tile = writeOp(writer, op);
  if (writer.length > MAX_OP_VECTORS) return null;
  return { data: writer.finish(), bounds: clipBounds(opBounds(op), op.clip), tile };
}

function packLights(field: LightField): Float32Array {
  const writer = vectorWriter();
  const lights = field.lights.slice(0, MAX_LIGHTS);
  writer.push(...field.eye, lights.length);
  writer.push(...field.ambient.radiance, field.stage.radius);
  for (const light of lights) {
    writer.push(...light.position, light.size);
    writer.push(...light.radiance, light.falloff);
    writer.push(light.nearest, 0, 0, 0);
  }
  while (writer.length < LIGHT_VECTORS) writer.push(0, 0, 0, 0);
  return writer.finish();
}

function opBounds(op: PaintOp): CssBox {
  if (op.kind === 'shadow') return unionBoxes(op.layers.map((layer) => shadowBounds(op.shape, layer)));
  if (op.kind === 'body') return unionBoxes(op.layers.map(layerBounds));
  const reach =
    op.radius + op.width / 2 + Math.max(op.blur, ...op.glows.map((glow) => glow.blur)) * SHADOW_REACH_SIGMAS;
  return { x: op.center[0] - reach, y: op.center[1] - reach, width: reach * 2, height: reach * 2 };
}

function writeOp(writer: VectorWriter, op: PaintOp): GrainTile | null {
  switch (op.kind) {
    case 'shadow':
      writer.push(op.layers.length, op.clipOut ? 1 : 0, 0, 0);
      writeShape(writer, op.shape);
      for (const layer of op.layers) writeShadow(writer, layer);
      return null;
    case 'body':
      writer.push(op.layers.length, 0, 0, 0);
      return op.layers.reduce<GrainTile | null>((tile, layer) => writeLayer(writer, layer) ?? tile, null);
    case 'stroke':
      writer.push(op.glows.length, op.dots?.count ?? 0, op.dots?.step ?? 0, 0);
      writer.push(op.center[0], op.center[1], op.radius, op.width);
      writer.push(op.start, op.sweep, op.blur, 0);
      writer.push(...premultiplied(op.color));
      for (const glow of op.glows) {
        writer.push(glow.blur, 0, 0, 0);
        writer.push(...premultiplied(glow.color));
      }
      return null;
  }
}

function writeLayer(writer: VectorWriter, layer: BodyLayer): GrainTile | null {
  writer.push(LAYER_KINDS[layer.kind], 0, 0, 0);
  writeShape(writer, layer.area);
  switch (layer.kind) {
    case 'fill':
      writer.push(BLEND_MODES[layer.blend], layer.opacity, layer.blur, layer.mask === null ? 0 : 1);
      writePaint(writer, layer.paint);
      if (layer.mask !== null) writePaint(writer, layer.mask);
      return null;
    case 'inset':
      writeShadow(writer, layer.shadow);
      return null;
    case 'grain':
      writer.push(layer.origin[0], layer.origin[1], layer.tile.size, layer.amount);
      writer.push(layer.mean, layer.contrast, layer.speckle.amount, layer.speckle.threshold);
      writer.push(layer.speckle.scale, layer.speckle.offset[0], layer.speckle.offset[1], 0);
      return layer.tile;
  }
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
    writer.push(paint.gloss, paint.dome, paint.height, 0);
    writer.push(frame.x + frame.width / 2, frame.y + frame.height / 2, frame.width / 2, frame.height / 2);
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

function shadowBounds(shape: Shape, layer: ShadowLayer): CssBox {
  const reach = Math.max(0, layer.spread) + (layer.blur / 2) * SHADOW_REACH_SIGMAS + 1;
  const bounds = rotatedBounds(shape);
  return inflate({ ...bounds, x: bounds.x + layer.offset[0], y: bounds.y + layer.offset[1] }, reach);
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
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function inflate(box: CssBox, by: number): CssBox {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 };
}

type VectorWriter = {
  readonly length: number;
  push(...values: number[]): void;
  finish(): Float32Array;
};

function vectorWriter(): VectorWriter {
  const values: number[] = [];
  return {
    get length() {
      return values.length / 4;
    },
    push: (...pushed) => {
      for (let index = 0; index < 4; index++) values.push(pushed[index] ?? 0);
    },
    finish: () => Float32Array.from(values),
  };
}

export { LIGHT_VECTORS, MAX_LIGHTS, MAX_OP_VECTORS, packLights, packOp };
export type {
  Blend,
  BodyLayer,
  BodyOp,
  FillLayer,
  GradientStop,
  GrainLayer,
  GrainTile,
  InsetLayer,
  PackedOp,
  Paint,
  PaintOp,
  ShadowLayer,
  ShadowOp,
  Shape,
  StrokeGlow,
  StrokeOp,
};
