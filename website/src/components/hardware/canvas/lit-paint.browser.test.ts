import { expect, test } from 'vitest';
import { createCanvasRenderer, type CanvasFrame } from './canvas-renderer';
import type { CssBox, Rgb } from './kit-tokens';
import { lightField, stageOf, surfaceColor, type LightField, type Point } from './light-model';
import { LIGHT_RIG, type LightRigSettings } from './light-rig';
import { SURFACE_MATERIAL } from './materials';
import {
  packLights,
  UNTEXTURED,
  type Paint,
  type PaintOp,
  type ShadowLayer,
  type Shape,
  type Texture,
} from './paint-ops';

type Variant = { readonly paint: Paint; readonly expected: (field: LightField, point: Point) => Rgb };

type Pixels = { readonly levels: Uint8Array; readonly width: number; readonly height: number };

type Panel = { draw(ops: readonly PaintOp[], field: LightField): Promise<Pixels>; dispose(): void };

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
const METALS = [0, 0.6];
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
const GRAIN_ONLY: Texture = { ...UNTEXTURED, grain: SURFACE_MATERIAL.grain };
const PLATE: Rgb = [0x81 / 255, 0x84 / 255, 0x7b / 255];
const VISIBLE_GRAIN = 0.5;
const RING_SPACING = 4;
const RING_WIDTH = 3;
const RING_DEPTH = 0.5;
const VISIBLE_RINGS = 1;
const LEVELS = 255;
const FRAME_LIMIT = 600;
const CHANNELS = 4;
const GREEN = 1;
const WHITE_LEVEL_MIN = 240;
const GREY_LEVEL_MIN = 120;
const GREY_LEVEL_MAX = 140;
const BLACK_LEVEL_MAX = 10;

test('the shader lights a panel the way surfaceColor does', async () => {
  const variants = ALBEDOS.flatMap((albedo) =>
    ROUGHNESS.flatMap((roughness) =>
      METALS.map((metal): Variant => ({
        paint: litPaint(albedo, { roughness, metal }, null),
        expected: (field, point) => surfaceColor(field, albedo, { roughness, metal }, point),
      }))
    )
  );
  expect(await worstDifference(variants)).toBeLessThanOrEqual(1);
});

test('grain textures the panel without moving its average colour', async () => {
  const panel = createPanel();
  const finish = { roughness: SURFACE_MATERIAL.roughness, metal: SURFACE_MATERIAL.metal };
  for (const rig of RIGS) {
    const field = fieldOf(rig);
    const plain = await panel.draw([fillOp(litPaint(PLATE, finish, null))], field);
    const grained = await panel.draw([fillOp(litPaint(PLATE, finish, GRAIN_ONLY))], field);
    expect(Math.abs(meanLevel(grained) - meanLevel(plain))).toBeLessThan(0.5);
    expect(neighbourContrast(grained)).toBeGreaterThan(neighbourContrast(plain) + VISIBLE_GRAIN);
  }
  panel.dispose();
});

test('rings groove the panel only once they have depth', async () => {
  const panel = createPanel();
  const field = fieldOf(LIGHT_RIG);
  const finish = { roughness: 0.5, metal: 0 };
  const plain = await panel.draw([fillOp(litPaint(PLATE, finish, null))], field);
  const shallow = await panel.draw([fillOp(litPaint(PLATE, finish, ringed(0)))], field);
  const grooved = await panel.draw([fillOp(litPaint(PLATE, finish, ringed(RING_DEPTH)))], field);
  expect(shallow.levels).toEqual(plain.levels);
  expect(neighbourContrast(grooved)).toBeGreaterThan(neighbourContrast(plain) + VISIBLE_RINGS);
  panel.dispose();
});

test('a mask fades an inset and a fill across the panel', async () => {
  const panel = createPanel();
  const field = fieldOf(LIGHT_RIG);
  const fade: Paint = {
    kind: 'linear',
    angle: 90,
    frame: BOX,
    stops: [
      { at: 0, color: [0, 0, 0, 1] },
      { at: 1, color: [0, 0, 0, 0] },
    ],
    repeating: false,
  };
  const grey: Paint = { kind: 'solid', color: [0.5, 0.5, 0.5, 1] };
  const ring: ShadowLayer = { offset: [0, 0], blur: 0, spread: 20, color: [1, 1, 1, 1] };
  const masked = await panel.draw(
    [
      {
        kind: 'body',
        layers: [
          { kind: 'fill', area: BOX, paint: grey, mask: null, blend: 'normal', opacity: 1, blur: 0 },
          { kind: 'inset', area: BOX, shadow: ring, mask: fade },
        ],
        clip: null,
        covered: null,
      },
    ],
    field
  );
  expect(levelAt(masked, 3, 80, GREEN)).toBeGreaterThan(WHITE_LEVEL_MIN);
  expect(levelAt(masked, 338, 80, GREEN)).toBeLessThan(GREY_LEVEL_MAX);
  const faded = await panel.draw(
    [
      {
        kind: 'body',
        layers: [{ kind: 'fill', area: BOX, paint: grey, mask: fade, blend: 'normal', opacity: 1, blur: 0 }],
        clip: null,
        covered: null,
      },
    ],
    field
  );
  expect(levelAt(faded, 3, 80, GREEN)).toBeGreaterThan(GREY_LEVEL_MIN);
  expect(levelAt(faded, 338, 80, GREEN)).toBeLessThan(BLACK_LEVEL_MAX);
  panel.dispose();
});

async function worstDifference(variants: readonly Variant[]): Promise<number> {
  const panel = createPanel();
  let worst = 0;
  for (const rig of RIGS) {
    const field = fieldOf(rig);
    for (const variant of variants) {
      const pixels = await panel.draw([fillOp(variant.paint)], field);
      for (const [x, y] of POINTS) {
        const expected = variant.expected(field, [x + 0.5, y + 0.5, 0]);
        for (const channel of [0, 1, 2]) {
          worst = Math.max(worst, Math.abs(levelAt(pixels, x, y, channel) - expected[channel] * LEVELS));
        }
      }
    }
  }
  panel.dispose();
  return worst;
}

function createPanel(): Panel {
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
  const { width, height } = PANEL;
  created.renderer.resize({ cssWidth: width, cssHeight: height, deviceWidth: width, deviceHeight: height });
  return {
    draw: async (ops, field) => {
      frame = { ops, lights: packLights(field), moving: false };
      const before = painted;
      created.renderer.invalidate();
      for (let wait = 0; wait < FRAME_LIMIT && painted === before; wait++) await nextFrame();
      const levels = new Uint8Array(width * height * CHANNELS);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, levels);
      return { levels, width, height };
    },
    dispose: () => {
      created.renderer.dispose();
      canvas.remove();
    },
  };
}

function litPaint(albedo: Rgb, finish: { roughness: number; metal: number }, texture: Texture | null): Paint {
  return { kind: 'lit', albedo: [...albedo, 1], ...finish, dome: 0, height: 0, frame: BOX, texture };
}

function ringed(depth: number): Texture {
  return { ...UNTEXTURED, rings: { spacing: RING_SPACING, width: RING_WIDTH, depth } };
}

function fieldOf(rig: LightRigSettings): LightField {
  const field = lightField(rig, stageOf(PANEL));
  if (field === null) throw new Error('unreadable rig');
  return field;
}

function levelAt(pixels: Pixels, x: number, y: number, channel: number): number {
  return pixels.levels[((pixels.height - 1 - y) * pixels.width + x) * CHANNELS + channel];
}

function meanLevel(pixels: Pixels): number {
  let sum = 0;
  for (let index = GREEN; index < pixels.levels.length; index += CHANNELS) sum += pixels.levels[index];
  return sum / (pixels.width * pixels.height);
}

function neighbourContrast(pixels: Pixels): number {
  let sum = 0;
  for (let y = 0; y < pixels.height; y++) {
    for (let x = 1; x < pixels.width; x++)
      sum += Math.abs(levelAt(pixels, x, y, GREEN) - levelAt(pixels, x - 1, y, GREEN));
  }
  return sum / ((pixels.width - 1) * pixels.height);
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
