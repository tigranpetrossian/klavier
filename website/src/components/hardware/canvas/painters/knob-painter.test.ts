import { describe, expect, it } from 'vitest';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG, type LightRigSettings } from '../light-rig';
import { KNOB_MATERIAL, RECESS_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintKnob, type KnobDial } from './knob-painter';

const BORDER: Shape = { x: 100, y: 100, width: 88, height: 88, radii: [44, 44, 44, 44], rotation: 0 };
const PADDING: Shape = { x: 103, y: 103, width: 82, height: 82, radii: [41, 41, 41, 41], rotation: 0 };
const BOXES = { border: BORDER, padding: PADDING, margin: 0, marks: [] };

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintKnob', () => {
  it('lights the arc up to the turn and the dots it has passed', () => {
    const arc = paint(LIGHT_RIG, { turn: 0.5, scale: 'arc', sweep: 270, dots: 11 });
    const lit = arc.filter((op) => op.kind === 'stroke').at(-1);
    expect(lit?.kind === 'stroke' && lit.sweep).toBe(135);
    const dots = paint(LIGHT_RIG, { turn: 0.5, scale: 'lit-dots', sweep: 270, dots: 11 });
    const counts = dots.flatMap((op) => (op.kind === 'stroke' ? [op.dots?.count] : []));
    expect(counts).toEqual([11, 6]);
  });

  it('turns the pointer about the knob centre', () => {
    const [, , pointer] = paint(LIGHT_RIG, { turn: 1, scale: 'none', sweep: 270, dots: 11 });
    expect(pointer?.kind === 'shadow' && pointer.shape.rotation).toBe(135);
  });

  it('keeps the cap fills the same whatever the scene shadows are', () => {
    const dial: KnobDial = { turn: 0.5, scale: 'none', sweep: 270, dots: 11 };
    const shadowed: LightRigSettings = { ...LIGHT_RIG, shadows: 2, shadow: { ...LIGHT_RIG.shadow, color: '#ff0000' } };
    const original = capFills(paint(LIGHT_RIG, dial));
    expect(original).toHaveLength(2);
    expect(capFills(paint(shadowed, dial))).toEqual(original);
  });
});

function capFills(ops: ReturnType<typeof paint>) {
  return ops.flatMap((op) =>
    op.kind === 'body' ? op.layers.filter((layer) => layer.kind === 'fill' && layer.area === PADDING) : []
  );
}

function paint(settings: LightRigSettings, dial: KnobDial) {
  return paintKnob(BOXES, dial, {
    light: field(settings),
    material: KNOB_MATERIAL,
    recess: RECESS_MATERIAL,
    surface: [0.5, 0.52, 0.47],
    ink: [0.93, 0.95, 0.91],
  });
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(settings, stageOf(PANEL));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
