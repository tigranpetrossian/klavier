import { describe, expect, it } from 'vitest';
import type { CssBox, Rgb } from './kit-tokens';
import {
  lightField,
  lightsAt,
  mixOklab,
  stageOf,
  surfaceColor,
  type LightField,
  type LocalLight,
  type Point,
} from './light-model';
import { LIGHT_RIG, type Light, type LightRigSettings } from './light-rig';

const PANEL: CssBox = { x: 40, y: 40, width: 1200, height: 500 };
const CENTER: Point = [640, 290, 0];
const LEFT: Point = [240, 290, 0];
const RIGHT: Point = [1040, 290, 0];
const GREY: Rgb = [0.5, 0.5, 0.5];
const CLOSE: Light = { ...LIGHT_RIG.key, angle: 0, elevation: 80, distance: 0.3, falloff: 0 };

describe('lightField', () => {
  it('lights the default rig from the key light alone until the fill is switched on', () => {
    expect(field(LIGHT_RIG).lights).toHaveLength(1);
    expect(field({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } }).lights).toHaveLength(2);
  });

  it('leaves only ambient light and contact shadows when the key light is switched off', () => {
    const off = field({ ...LIGHT_RIG, key: { ...CLOSE, enabled: false } });
    const [key] = lightsAt(off, CENTER);
    expect([key.gloss, key.darkness]).toEqual([0, 0]);
    expect(key.shade).toEqual(lightsAt(field({ ...LIGHT_RIG, key: CLOSE }), CENTER)[0].shade);
    expect(surface(off, LEFT)).toEqual(surface(off, CENTER));
  });

  it('refuses a rig whose colors cannot be read', () => {
    expect(lightField({ ...LIGHT_RIG, shadow: { ...LIGHT_RIG.shadow, color: '#zz' } }, stageOf(PANEL))).toBeNull();
  });
});

describe('lightsAt', () => {
  it('shades every part the same way under a far light', () => {
    const far = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, distance: 30 } });
    const [left] = lightsAt(far, LEFT);
    const [right] = lightsAt(far, RIGHT);
    expect(Math.abs(left.shadeAngle - right.shadeAngle)).toBeLessThan(4);
    expect(left.slope / right.slope).toBeCloseTo(1, 1);
  });

  it('points shadows away from a close light', () => {
    const close = field({ ...LIGHT_RIG, key: CLOSE });
    const [left] = lightsAt(close, LEFT);
    const [right] = lightsAt(close, RIGHT);
    expect(left.shade[0]).toBeLessThan(-0.9);
    expect(right.shade[0]).toBeGreaterThan(0.9);
  });

  it('lengthens shadows farther from a close light', () => {
    const close = field({ ...LIGHT_RIG, key: CLOSE });
    const [near] = lightsAt(close, CENTER);
    const [far] = lightsAt(close, RIGHT);
    expect(far.slope).toBeGreaterThan(near.slope);
  });

  it('never brightens a part with falloff', () => {
    const plain = field({ ...LIGHT_RIG, key: { ...CLOSE, falloff: 0 } });
    const falling = field({ ...LIGHT_RIG, key: { ...CLOSE, falloff: 2 } });
    for (const anchor of [LEFT, CENTER, RIGHT, [40, 40, 0] satisfies Point]) {
      const [lit] = lightsAt(plain, anchor);
      const [dimmed] = lightsAt(falling, anchor);
      expect(dimmed.gloss).toBeLessThanOrEqual(lit.gloss);
    }
  });

  it('keeps falloff visible however far away the light is', () => {
    for (const distance of [0.5, 5, 30]) {
      const falling = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, angle: -90, distance, falloff: 1 } });
      const [near] = lightsAt(falling, LEFT);
      const [far] = lightsAt(falling, RIGHT);
      expect(far.gloss / near.gloss).toBeLessThan(0.75);
    }
  });

  it('weakens shadows as ambient light rises', () => {
    const darkness = (ambient: number) =>
      lightsAt(field({ ...LIGHT_RIG, ambient: { ...LIGHT_RIG.ambient, intensity: ambient } }), CENTER)[0].darkness;
    expect(darkness(0.6)).toBeLessThan(darkness(0.2));
    expect(darkness(1)).toBe(0);
  });

  it('keeps the lighting when the window and panel grow together', () => {
    const scaled = field(LIGHT_RIG, stageOf(scaledBox(PANEL, 2)));
    const original = lightsAt(field(LIGHT_RIG), RIGHT);
    const grown = lightsAt(scaled, [RIGHT[0] * 2, RIGHT[1] * 2, 0]);
    expect(weights(grown[0])).toEqual(weights(original[0]).map((value) => expect.closeTo(value, 9)));
  });
});

describe('surfaceColor', () => {
  it('brightens a lit surface as the light grows stronger', () => {
    const dim = surface(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, intensity: 0.5 } }), CENTER);
    const bright = surface(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, intensity: 1.5 } }), CENTER);
    for (const channel of [0, 1, 2]) expect(bright[channel]).toBeGreaterThan(dim[channel]);
  });

  it('flattens a close light pool as ambient light rises', () => {
    const contrast = (ambient: number) => {
      const scene = field({ ...LIGHT_RIG, key: CLOSE, ambient: { ...LIGHT_RIG.ambient, intensity: ambient } });
      return surface(scene, CENTER)[1] / surface(scene, RIGHT)[1];
    };
    expect(contrast(0.2)).toBeGreaterThan(1.2);
    expect(contrast(0.6)).toBeLessThan(contrast(0.2));
    expect(contrast(1)).toBeCloseTo(1, 12);
  });

  it('never brightens a surface with falloff', () => {
    const plain = field({ ...LIGHT_RIG, key: { ...CLOSE, falloff: 0 } });
    const falling = field({ ...LIGHT_RIG, key: { ...CLOSE, falloff: 3 } });
    for (const point of [LEFT, CENTER, RIGHT]) {
      expect(surface(falling, point)[1]).toBeLessThanOrEqual(surface(plain, point)[1]);
    }
  });

  it('rolls a blown-out highlight toward white instead of clipping it flat', () => {
    const blinding = (intensity: number) =>
      surface(
        field({ ...LIGHT_RIG, key: { ...CLOSE, intensity }, ambient: { ...LIGHT_RIG.ambient, intensity: 0 } }),
        CENTER
      );
    const levels = [3, 6, 12].map((intensity) => blinding(intensity)[1]);
    expect(levels[1]).toBeGreaterThan(levels[0]);
    expect(levels[2]).toBeGreaterThan(levels[1]);
    expect(levels[2]).toBeLessThan(1);
  });

  it('keeps the lighting when the window and panel grow together', () => {
    const grown = surface(field(LIGHT_RIG, stageOf(scaledBox(PANEL, 3))), [RIGHT[0] * 3, RIGHT[1] * 3, 0]);
    const original = surface(field(LIGHT_RIG), RIGHT);
    expect(grown).toEqual(original.map((value) => expect.closeTo(value, 9)));
  });
});

describe('mixOklab', () => {
  it('matches the pixels Chrome renders for color-mix(in oklab)', () => {
    expect(mixedLevels([0xe7, 0x60, 0x26], 0.6)).toEqual([252, 194, 173]);
    expect(mixedLevels([0x17, 0x19, 0x16], 0.09)).toEqual([40, 42, 39]);
  });
});

function field(settings: LightRigSettings, stage = stageOf(PANEL)): LightField {
  const resolved = lightField(settings, stage);
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}

function surface(scene: LightField, point: Point): Rgb {
  return surfaceColor(scene, GREY, 0.2, point);
}

function weights(light: LocalLight): number[] {
  return [...light.toward, light.slope, light.penumbra, light.gloss, light.darkness];
}

function scaledBox(box: CssBox, by: number): CssBox {
  return { x: box.x * by, y: box.y * by, width: box.width * by, height: box.height * by };
}

function mixedLevels(levels: readonly [number, number, number], towardWhite: number): number[] {
  const [red, green, blue] = levels.map((level) => level / 255);
  return mixOklab([red, green, blue], [1, 1, 1], towardWhite).map((channel) => Math.round(channel * 255));
}
