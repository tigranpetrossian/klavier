import { describe, expect, it } from 'vitest';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG, type LightRigSettings } from '../light-rig';
import { SURFACE_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintSurface } from './surface-painter';

const BOX: Shape = { x: 36, y: 36, width: 1368, height: 600, radii: [28, 28, 28, 28], rotation: 0 };

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintSurface', () => {
  it('drops the slab shadows away from the light', () => {
    const [shadow] = paint(LIGHT_RIG);
    const offsets = shadow?.kind === 'shadow' ? shadow.layers.map((layer) => layer.offset) : [];
    expect(offsets).toHaveLength(3);
    for (const [x, y] of offsets) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
    }
  });

  it('casts one contact shadow and a cast shadow per light', () => {
    const [shadow, body] = paint({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } });
    expect(shadow?.kind === 'shadow' && shadow.layers).toHaveLength(1 + 2 * 2);
    expect(body?.kind === 'body' && body.layers.length).toBe(2);
  });

  it('paints the top as a flat lit face across the panel', () => {
    const [, body] = paint(LIGHT_RIG);
    const [top] = body?.kind === 'body' ? body.layers : [];
    const surfacePaint = top?.kind === 'fill' ? top.paint : null;
    expect(surfacePaint?.kind).toBe('lit');
    expect(surfacePaint?.kind === 'lit' && surfacePaint.frame).toEqual(BOX);
    expect(surfacePaint?.kind === 'lit' && surfacePaint.dome).toBe(0);
  });

  it('gives the top the metal, grain and mottle of the material', () => {
    const [, body] = paint(LIGHT_RIG);
    const [top] = body?.kind === 'body' ? body.layers : [];
    const surfacePaint = top?.kind === 'fill' && top.paint.kind === 'lit' ? top.paint : null;
    expect(surfacePaint?.metal).toBe(SURFACE_MATERIAL.metal);
    expect(surfacePaint?.texture).toEqual({ grain: SURFACE_MATERIAL.grain, mottle: SURFACE_MATERIAL.mottle });
  });
});

function paint(settings: LightRigSettings) {
  return paintSurface(BOX, field(settings), SURFACE_MATERIAL);
}

function field(settings: LightRigSettings): LightField {
  const resolved = lightField(settings, stageOf(PANEL));
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}
