import { expect, test } from 'vitest';
import { createCanvasRenderer, type CanvasFrame } from './canvas-renderer';
import type { CssBox, Rgb } from './kit-tokens';
import { lightField, stageOf, surfaceColor, type LightField, type Point } from './light-model';
import { LIGHT_RIG, type LightRigSettings } from './light-rig';
import { packLights, type Paint, type PaintOp, type Shape } from './paint-ops';

type Variant = { readonly paint: Paint; readonly expected: (field: LightField, point: Point) => Rgb };

const PANEL: CssBox = { x: 0, y: 0, width: 342, height: 160 };
const BOX: Shape = { ...PANEL, radii: [0, 0, 0, 0], rotation: 0 };
const POINTS: readonly (readonly [x: number, y: number])[] = [
  [171, 80],
  [5, 5],
  [336, 154],
  [60, 30],
  [300, 20],
  [20, 140],
];
const ALBEDOS: readonly Rgb[] = [
  [0x7e / 255, 0x81 / 255, 0x75 / 255],
  [1, 1, 1],
  [0xe7 / 255, 0x60 / 255, 0x26 / 255],
];
const ROUGHNESS = [0.1, 0.5, 1];
const RIGS: readonly LightRigSettings[] = [
  LIGHT_RIG,
  { ...LIGHT_RIG, exposure: 1, highlights: 2, key: { ...LIGHT_RIG.key, elevation: 90, size: 2 } },
  {
    ...LIGHT_RIG,
    ambient: { ...LIGHT_RIG.ambient, intensity: 0.02 },
    key: { ...LIGHT_RIG.key, elevation: 15, distance: 2, falloff: 1, color: '#ffb159' },
  },
  {
    ...LIGHT_RIG,
    fill: { ...LIGHT_RIG.fill, enabled: true, intensity: 2, falloff: 0.7 },
    ambient: { intensity: 0.4, color: '#ccdeff' },
  },
];
const LEVELS = 255;
const FRAME_LIMIT = 600;

test('the shader lights a panel the way surfaceColor does', async () => {
  const variants = ALBEDOS.flatMap((albedo) =>
    ROUGHNESS.map((roughness): Variant => ({
      paint: { kind: 'lit', albedo: [...albedo, 1], roughness, dome: 0, height: 0, frame: BOX },
      expected: (field, point) => surfaceColor(field, albedo, roughness, point),
    }))
  );
  expect(await worstDifference(variants)).toBeLessThanOrEqual(1);
});

async function worstDifference(variants: readonly Variant[]): Promise<number> {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  let frame: CanvasFrame = { ops: [], lights: new Float32Array(), moving: false };
  let painted = 0;
  const created = createCanvasRenderer(canvas, {
    paint: () => {
      painted += 1;
      return frame;
    },
    onStatus: () => undefined,
    transparent: false,
  });
  const gl = canvas.getContext('webgl2');
  if (!created.ok || gl === null) throw new Error('no WebGL2');
  created.renderer.resize({ cssWidth: 342, cssHeight: 160, deviceWidth: 342, deviceHeight: 160 });
  let worst = 0;
  for (const rig of RIGS) {
    const field = lightField(rig, stageOf(PANEL));
    if (field === null) throw new Error('unreadable rig');
    for (const variant of variants) {
      frame = { ops: [fillOp(variant.paint)], lights: packLights(field), moving: false };
      const before = painted;
      created.renderer.invalidate();
      for (let wait = 0; wait < FRAME_LIMIT && painted === before; wait++) await nextFrame();
      for (const [x, y] of POINTS) {
        const expected = variant.expected(field, [x + 0.5, y + 0.5, 0]);
        const actual = new Uint8Array(4);
        gl.readPixels(x, PANEL.height - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, actual);
        for (const channel of [0, 1, 2])
          worst = Math.max(worst, Math.abs(actual[channel] - expected[channel] * LEVELS));
      }
    }
  }
  created.renderer.dispose();
  canvas.remove();
  return worst;
}

function fillOp(paint: Paint): PaintOp {
  return {
    kind: 'body',
    layers: [{ kind: 'fill', area: BOX, paint, mask: null, blend: 'normal', opacity: 1, blur: 0 }],
    clip: null,
    covered: null,
  };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
