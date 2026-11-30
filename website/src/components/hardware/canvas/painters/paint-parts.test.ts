import { describe, expect, it } from 'vitest';
import type { KitTokens } from '../kit-tokens';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, type Light, type LightRigSettings } from '../light-rig';
import { readKitMaterials } from '../materials';
import type { PaintOp, ShadowLayer, Shape } from '../paint-ops';
import type { CanvasPart, MeasuredPart, PartBoxes } from '../canvas-registry';
import { paintParts, stageOfParts } from './paint-parts';

const TOKENS: KitTokens = { pageColor: [0.09, 0.098, 0.086], inkColor: [0.933, 0.949, 0.914], capLength: 40 };
const UNLIT_FILL: LightRigSettings = {
  ...LIGHT_RIG,
  fill: { ...LIGHT_RIG.fill, enabled: false, angle: 123, elevation: 20, intensity: 0.9, color: '#ff0000' },
};
const CLOSE: Light = { ...LIGHT_RIG.key, angle: 0, elevation: 80, distance: 0.3 };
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

  it('fades cast shadows but keeps contact shadows as ambient light rises', () => {
    const flat = paint({ ...LIGHT_RIG, ambient: { ...LIGHT_RIG.ambient, intensity: 0.7 } });
    const lit = paint(LIGHT_RIG);
    expect(longestShadow(flat, RIGHT_KNOB).color[3]).toBeLessThan(longestShadow(lit, RIGHT_KNOB).color[3]);
    expect(contactShadow(flat, RIGHT_KNOB).color[3]).toBe(contactShadow(lit, RIGHT_KNOB).color[3]);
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
  const layer = layers.at(-4);
  if (layer === undefined) throw new Error('no knob shadow');
  return layer;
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
