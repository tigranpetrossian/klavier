import { describe, expect, it } from 'vitest';
import type { KitTokens, Rgb, Rgba } from '../kit-tokens';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, type Light, type LightRigSettings } from '../light-rig';
import { readKitMaterials } from '../materials';
import type { BodyLayer, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import type { CanvasPart, MeasuredPart, PartBoxes } from '../canvas-registry';
import { paintParts, stageOfParts } from './paint-parts';

const TOKENS: KitTokens = { pageColor: [0.09, 0.098, 0.086], inkColor: [0.933, 0.949, 0.914], capLength: 40 };
const UNLIT_FILL: LightRigSettings = {
  ...LIGHT_RIG,
  fill: { ...LIGHT_RIG.fill, enabled: false, angle: 123, elevation: 20, intensity: 7, color: '#ff0000' },
};
const CLOSE: Light = { ...LIGHT_RIG.key, angle: 0, elevation: 85, distance: 2 };
const KNOB_CAST_LAYERS = 3;
const LEFT_KNOB = 14;
const RIGHT_KNOB = 7;
const PARTS: readonly MeasuredPart[] = [
  measured(1, null, { kind: 'backdrop' }, box(0, 0, 1440, 900, 0)),
  measured(2, null, { kind: 'surface' }, box(36, 36, 1368, 600, 28)),
  measured(3, 2, { kind: 'rule' }, box(66, 128, 1308, 1, 1)),
  measured(4, 2, { kind: 'key-bay' }, box(290, 444, 1084, 148, 8)),
  measured(5, 2, { kind: 'key', shape: 'rect', latched: true, segment: null }, box(404, 362, 90, 30, 7)),
  measured(6, 5, { kind: 'lamp', shape: 'pill', on: true }, box(424, 374, 8, 6, 2)),
  measured(RIGHT_KNOB, 2, { kind: 'knob', turn: 0.4, scale: 'arc', sweep: 270, dots: 11 }, box(1054, 202, 88, 88, 44)),
  measured(8, 2, { kind: 'slider-slot' }, box(1209, 190, 6, 176, 3)),
  measured(
    9,
    8,
    { kind: 'slider-strips', orientation: 'vertical', turn: 0.5, fill: true, meter: 0.3 },
    box(1211, 192, 2, 172, 0)
  ),
  measured(10, 2, { kind: 'slider-thumb', orientation: 'vertical', turn: 0.5 }, box(1199, 268, 26, 40, 4)),
  measured(11, 2, { kind: 'screen', window: 'glass' }, box(403, 189, 297, 149, 12)),
  measured(12, 11, { kind: 'glass' }, box(406, 192, 291, 143, 9)),
  measured(13, 2, { kind: 'meter-segment', zone: 'peak', lit: true }, box(1345, 195, 9, 4, 1)),
  measured(LEFT_KNOB, 2, { kind: 'knob', turn: 0.4, scale: 'dots', sweep: 270, dots: 11 }, box(250, 202, 88, 88, 44)),
];

describe('paintParts', () => {
  it('paints the default rig the same whatever an unlit fill light is set to', () => {
    expect(paint(LIGHT_RIG)).toEqual(paint(UNLIT_FILL));
  });

  it('casts another shadow from every raised part once the fill light is on', () => {
    const filled = paint({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } });
    expect(shadowLayers(filled)).toBeGreaterThan(shadowLayers(paint(LIGHT_RIG)));
  });

  it('points each part shadow away from a close light', () => {
    const ops = paint({ ...LIGHT_RIG, key: CLOSE });
    expect(longestShadow(ops, LEFT_KNOB).offset[0]).toBeLessThan(0);
    expect(longestShadow(ops, RIGHT_KNOB).offset[0]).toBeGreaterThan(0);
  });

  it('fades cast shadows but keeps contact shadows as the ambient light rises', () => {
    const flat = paint({ ...LIGHT_RIG, ambient: { ...LIGHT_RIG.ambient, intensity: 1.5 } });
    const lit = paint(LIGHT_RIG);
    expect(longestShadow(flat, RIGHT_KNOB).color[3]).toBeLessThan(longestShadow(lit, RIGHT_KNOB).color[3]);
    expect(contactShadow(flat, RIGHT_KNOB).color[3]).toBe(contactShadow(lit, RIGHT_KNOB).color[3]);
  });

  it('scales cast shadows with Shadows and leaves contact shadows alone', () => {
    const deep = paint({ ...LIGHT_RIG, shadows: 2 });
    const lit = paint(LIGHT_RIG);
    expect(longestShadow(deep, RIGHT_KNOB).color[3]).toBeCloseTo(2 * longestShadow(lit, RIGHT_KNOB).color[3], 9);
    expect(contactShadow(deep, RIGHT_KNOB)).toEqual(contactShadow(lit, RIGHT_KNOB));
  });

  it('scales contact shadows with Occlusion and leaves cast shadows alone', () => {
    const open = paint({ ...LIGHT_RIG, shadow: { ...LIGHT_RIG.shadow, occlusion: 0.5 } });
    const lit = paint(LIGHT_RIG);
    expect(contactShadow(open, RIGHT_KNOB).color[3]).toBeCloseTo(contactShadow(lit, RIGHT_KNOB).color[3] / 2, 9);
    expect(longestShadow(open, RIGHT_KNOB)).toEqual(longestShadow(lit, RIGHT_KNOB));
  });

  it('stretches shadows with Depth without darkening them', () => {
    const deep = longestShadow(paint({ ...LIGHT_RIG, shadow: { ...LIGHT_RIG.shadow, depth: 2 } }), RIGHT_KNOB);
    const lit = longestShadow(paint(LIGHT_RIG), RIGHT_KNOB);
    expect(deep.offset[0]).toBeCloseTo(2 * lit.offset[0], 9);
    expect(deep.offset[1]).toBeCloseTo(2 * lit.offset[1], 9);
    expect(deep.blur).toBeCloseTo(2 * lit.blur, 9);
    expect(deep.color[3]).toBe(lit.color[3]);
  });

  it('takes every painted glint away with Highlights and leaves the shadows', () => {
    const matte = paint({ ...LIGHT_RIG, highlights: 0 });
    const lit = paint(LIGHT_RIG);
    const glint = mainLightColor(LIGHT_RIG);
    expect(glintAlpha(lit, glint)).toBeGreaterThan(0);
    expect(glintAlpha(matte, glint)).toBe(0);
    expect(longestShadow(matte, RIGHT_KNOB)).toEqual(longestShadow(lit, RIGHT_KNOB));
  });

  it('brightens the brushed metal glints in step with Highlights', () => {
    const glint = mainLightColor(LIGHT_RIG);
    const brushed = (highlights: number) => brushedGlintAlpha(paint({ ...LIGHT_RIG, highlights }), glint);
    expect(brushed(1.4)).toBeCloseTo(1.4 * brushed(1), 9);
  });

  it('paints a lone fill light exactly like a key light in the same place', () => {
    const soloFill = {
      ...LIGHT_RIG,
      key: { ...LIGHT_RIG.key, enabled: false },
      fill: { ...LIGHT_RIG.fill, ...LIGHT_RIG.key },
    };
    expect(paint(soloFill)).toEqual(paint(LIGHT_RIG));
  });

  it('lights the panel the same in a larger window', () => {
    const wide = PARTS.map((part) =>
      part.part.kind === 'backdrop' ? { ...part, boxes: box(0, 0, 2560, 1440, 0) } : part
    );
    expect(stageOfParts(wide)).toEqual(stageOfParts(PARTS));
    expect(paintWith(wide, LIGHT_RIG).slice(1)).toEqual(paintWith(PARTS, LIGHT_RIG).slice(1));
  });
});

function paint(settings: LightRigSettings): PaintOp[] {
  return paintWith(PARTS, settings);
}

function paintWith(parts: readonly MeasuredPart[], settings: LightRigSettings): PaintOp[] {
  return paintParts(parts, {
    light: field(parts, settings),
    materials: readKitMaterials(),
    tokens: TOKENS,
    motion: new Map(),
  });
}

function shadowLayers(ops: readonly PaintOp[]): number {
  return ops.reduce((count, op) => count + (op.kind === 'shadow' ? op.layers.length : 0), 0);
}

function knobShadow(ops: readonly PaintOp[], id: number): readonly ShadowLayer[] {
  const border = PARTS.find((part) => part.id === id)?.boxes.border;
  const op = ops.find((candidate) => candidate.kind === 'shadow' && candidate.shape === border);
  return op?.kind === 'shadow' ? op.layers : [];
}

function longestShadow(ops: readonly PaintOp[], id: number): ShadowLayer {
  const layer = knobShadow(ops, id).at(-1);
  if (layer === undefined) throw new Error('no knob shadow');
  return layer;
}

function contactShadow(ops: readonly PaintOp[], id: number): ShadowLayer {
  const layers = knobShadow(ops, id);
  const layer = layers.at(-KNOB_CAST_LAYERS - 1);
  if (layer === undefined) throw new Error('no knob shadow');
  return layer;
}

function mainLightColor(settings: LightRigSettings): Rgb {
  return field(PARTS, settings).lights[0].color;
}

function glintAlpha(ops: readonly PaintOp[], color: Rgb): number {
  return alphaOf(bodyLayers(ops).flatMap(layerColors), color);
}

function brushedGlintAlpha(ops: readonly PaintOp[], color: Rgb): number {
  const conicStops = bodyLayers(ops).flatMap((layer) =>
    layer.kind === 'fill' && layer.paint.kind === 'conic' ? layer.paint.stops.map((stop) => stop.color) : []
  );
  return alphaOf(conicStops, color);
}

function bodyLayers(ops: readonly PaintOp[]): readonly BodyLayer[] {
  return ops.flatMap((op) => (op.kind === 'body' ? op.layers : []));
}

function alphaOf(colors: readonly Rgba[], color: Rgb): number {
  return colors
    .filter((rgba) => rgba[0] === color[0] && rgba[1] === color[1] && rgba[2] === color[2])
    .reduce((sum, rgba) => sum + rgba[3], 0);
}

function layerColors(layer: BodyLayer): readonly Rgba[] {
  if (layer.kind === 'inset') return [layer.shadow.color];
  if (layer.kind !== 'fill') return [];
  const { paint: fillPaint } = layer;
  if (fillPaint.kind === 'solid') return [fillPaint.color];
  if (fillPaint.kind === 'lit') return [];
  return fillPaint.stops.map((stop) => stop.color);
}

function field(parts: readonly MeasuredPart[], settings: LightRigSettings): LightField {
  const stage = stageOfParts(parts);
  const resolved = stage === null ? null : lightField(settings, stage);
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}

function measured(id: number, owner: number | null, part: CanvasPart, boxes: PartBoxes): MeasuredPart {
  return { id, owner, part, boxes, held: false };
}

function box(x: number, y: number, width: number, height: number, radius: number): PartBoxes {
  const border: Shape = { x, y, width, height, radii: [radius, radius, radius, radius], rotation: 0 };
  const inner = Math.max(0, radius - 1);
  const padding: Shape = {
    x: x + 1,
    y: y + 1,
    width: width - 2,
    height: height - 2,
    radii: [inner, inner, inner, inner],
    rotation: 0,
  };
  return { border, padding, margin: 0.5, marks: [] };
}
