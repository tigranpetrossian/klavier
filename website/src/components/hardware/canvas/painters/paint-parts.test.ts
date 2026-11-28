import { describe, expect, it } from 'vitest';
import type { KitTokens } from '../kit-tokens';
import { lightField, type LightField } from '../light-model';
import { LIGHT_RIG, resolveRig, type LightRigSettings } from '../light-rig';
import { readKitMaterials } from '../materials';
import type { PaintOp, Shape } from '../paint-ops';
import type { CanvasPart, MeasuredPart, PartBoxes } from '../canvas-registry';
import { paintParts } from './paint-parts';

const TOKENS: KitTokens = { pageColor: [0.09, 0.098, 0.086], inkColor: [0.933, 0.949, 0.914], capLength: 40 };
const MAIN_ONLY: LightRigSettings = {
  ...LIGHT_RIG,
  key: { enabled: false, angle: 123, elevation: 2, intensity: 0.9, color: '#ff0000' },
  ambient: { intensity: 0, color: '#00ff00', occlusion: 0.9 },
};
const PARTS: readonly MeasuredPart[] = [
  measured(1, null, { kind: 'backdrop' }, box(0, 0, 1440, 900, 0)),
  measured(2, null, { kind: 'surface' }, box(36, 36, 1368, 600, 28)),
  measured(3, 2, { kind: 'rule' }, box(66, 128, 1308, 1, 1)),
  measured(4, 2, { kind: 'key-bay' }, box(290, 444, 1084, 148, 8)),
  measured(5, 2, { kind: 'key', shape: 'rect', latched: true, segment: null }, box(404, 362, 90, 30, 7)),
  measured(6, 5, { kind: 'lamp', shape: 'pill', on: true }, box(424, 374, 8, 6, 2)),
  measured(7, 2, { kind: 'knob', turn: 0.4, scale: 'arc', sweep: 270, dots: 11 }, box(754, 202, 88, 88, 44)),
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
];

describe('paintParts', () => {
  it('paints the default rig exactly like its main light alone', () => {
    expect(paint(LIGHT_RIG)).toEqual(paint(MAIN_ONLY));
  });

  it('adds every directional term of an enabled key light', () => {
    const keyed = paint({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, enabled: true } });
    expect(shadowLayers(keyed)).toBeGreaterThan(shadowLayers(paint(LIGHT_RIG)));
  });

  it('lifts bodies and occludes raised parts under ambient light', () => {
    const ambient = paint({ ...LIGHT_RIG, ambient: { ...LIGHT_RIG.ambient, intensity: 0.3 } });
    const screens = ambient.flatMap((op) =>
      op.kind === 'body' ? op.layers.filter((layer) => layer.kind === 'fill' && layer.blend === 'screen') : []
    );
    expect(screens.length).toBeGreaterThanOrEqual(5);
    expect(shadowLayers(ambient)).toBeGreaterThan(shadowLayers(paint(LIGHT_RIG)));
  });
});

function paint(settings: LightRigSettings): PaintOp[] {
  return paintParts(PARTS, {
    light: field(settings),
    materials: readKitMaterials(),
    tokens: TOKENS,
    motion: new Map(),
  });
}

function shadowLayers(ops: readonly PaintOp[]): number {
  return ops.reduce((count, op) => count + (op.kind === 'shadow' ? op.layers.length : 0), 0);
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(resolveRig(settings));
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
