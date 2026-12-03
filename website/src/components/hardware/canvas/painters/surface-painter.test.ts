import { describe, expect, it } from 'vitest';
import { lightField, stageOf, type LightField } from '../light-model';
import { LIGHT_RIG, type LightRigSettings } from '../light-rig';
import { SURFACE_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { lightsOn } from './paint-helpers';
import { paintSurface } from './surface-painter';

const BOX: Shape = { x: 36, y: 36, width: 1368, height: 600, radii: [28, 28, 28, 28], rotation: 0 };
const CAST_LAYERS = 4;
const FACE_LAYERS = 3;

const PANEL = { x: 36, y: 36, width: 1368, height: 600 };

describe('paintSurface', () => {
  it('drops the cast shadows away from the light', () => {
    const [shadow] = paint(LIGHT_RIG);
    const [, ...cast] = shadow?.kind === 'shadow' ? shadow.layers : [];
    expect(cast).toHaveLength(CAST_LAYERS);
    for (const { offset } of cast) {
      expect(offset[0]).toBeGreaterThan(0);
      expect(offset[1]).toBeGreaterThan(0);
    }
  });

  it('casts one contact shadow and the cast shadows per light', () => {
    const [shadow, body] = paint({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } });
    expect(shadow?.kind === 'shadow' && shadow.layers).toHaveLength(1 + CAST_LAYERS * 2);
    expect(body?.kind === 'body' && body.layers.length).toBe(FACE_LAYERS + 2);
  });

  it('lights the edge toward each light and fades it toward the far corners', () => {
    const [, body] = paint(LIGHT_RIG);
    const rim = body?.kind === 'body' ? body.layers.at(-1) : undefined;
    const [key] = lightsOn(field(LIGHT_RIG), BOX);
    expect(rim?.kind === 'inset' && rim.shadow.offset).toEqual([
      key.shade[0] * SURFACE_MATERIAL.edge.width,
      key.shade[1] * SURFACE_MATERIAL.edge.width,
    ]);
    const fade = rim?.kind === 'inset' ? rim.mask : null;
    expect(fade?.kind === 'linear' && fade.angle).toBe(key.shadeAngle);
    expect(fade?.kind === 'linear' && fade.stops.map(({ at, color }) => [at, color[3]])).toEqual([
      [0, 1],
      [SURFACE_MATERIAL.edge.fade.start, 1],
      [SURFACE_MATERIAL.edge.fade.end, 0],
    ]);
  });

  it('takes the edge highlight away with Highlights', () => {
    const [, body] = paint({ ...LIGHT_RIG, highlights: 0 });
    const rims = body?.kind === 'body' ? body.layers.slice(FACE_LAYERS) : [];
    for (const rim of rims) expect(rim.kind === 'inset' && rim.shadow.color[3]).toBe(0);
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
    expect(surfacePaint?.texture).toMatchObject({ grain: SURFACE_MATERIAL.grain, mottle: SURFACE_MATERIAL.mottle });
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
