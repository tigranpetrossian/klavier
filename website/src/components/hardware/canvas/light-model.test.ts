import { converter, interpolate, type P3 } from 'culori/fn';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseColor, type CssBox, type Rgb } from './kit-tokens';
import {
  lightField,
  lightsAt,
  linearRgb,
  mixOklab,
  stageOf,
  surfaceColor,
  type LightField,
  type LocalLight,
  type Point,
  type SurfaceFinish,
} from './light-model';
import { LIGHT_RIG, type Light, type LightRigSettings } from './light-rig';
import { SURFACE_MATERIAL } from './materials';
import type { Color } from '@/lib/tuner/tunable';

const PANEL: CssBox = { x: 40, y: 40, width: 1200, height: 500 };
const CENTER: Point = [640, 290, 0];
const LEFT: Point = [240, 290, 0];
const RIGHT: Point = [1040, 290, 0];
const GREY: Rgb = [0.5, 0.5, 0.5];
const FAINT_GREY: Rgb = [0.05, 0.05, 0.05];
const GREY_FINISH: SurfaceFinish = { roughness: 0.5, metal: 0 };
const MATTE: SurfaceFinish = { roughness: 1, metal: 0 };
const CLOSE: Light = { ...LIGHT_RIG.key, angle: 0, elevation: 85, distance: 2, falloff: 0 };
const AUTHORED_RIG: LightRigSettings = {
  ...LIGHT_RIG,
  exposure: 0,
  highlights: 1,
  shadows: 1,
  key: {
    ...LIGHT_RIG.key,
    enabled: true,
    intensity: 0.6 * Math.SQRT2,
    elevation: 45,
    size: 20,
    distance: 100,
    falloff: 0,
  },
  fill: { ...LIGHT_RIG.fill, enabled: false },
  ambient: { ...LIGHT_RIG.ambient, intensity: 0.4 },
};
const LUMINANCE: Rgb = [0.2289745641, 0.6917385218, 0.0792869141];
const P3_RED_ORANGE: Rgb = [0.9, 0.35, 0.1];
const P3_SKY_BLUE: Rgb = [0.2, 0.55, 0.85];
const PANEL_POINTS: Point[] = Array.from({ length: 13 * 6 }, (_, index) => [
  PANEL.x + ((index % 13) * PANEL.width) / 12,
  PANEL.y + (Math.floor(index / 13) * PANEL.height) / 5,
  0,
]);
const COLORS: readonly Color[] = ['#f0f2ee', '#ffffff', '#808080', '#ffb159', '#ccdeff', '#e76026'];
const RIGS = fc.record({
  exposure: fc.double({ min: -1, max: 1, noNaN: true }),
  keyIntensity: fc.double({ min: 0.1, max: 20, noNaN: true }),
  fillIntensity: fc.double({ min: 0.1, max: 20, noNaN: true }),
  ambientIntensity: fc.double({ min: 0.02, max: 2, noNaN: true }),
  keyOn: fc.boolean(),
  fillOn: fc.boolean(),
  angle: fc.double({ min: -180, max: 180, noNaN: true }),
  elevation: fc.double({ min: 15, max: 90, noNaN: true }),
  size: fc.double({ min: 2, max: 90, noNaN: true }),
  distance: fc.double({ min: 2, max: 100, noNaN: true }),
  falloff: fc.double({ min: 0, max: 2, noNaN: true }),
  keyColor: fc.constantFrom(...COLORS),
  ambientColor: fc.constantFrom(...COLORS),
});

const toP3 = converter('p3');
const toSrgb = converter('rgb');

describe('lightField', () => {
  it('lights the default rig from the key light alone until the fill is switched on', () => {
    expect(field(LIGHT_RIG).lights).toHaveLength(1);
    expect(field({ ...LIGHT_RIG, fill: { ...LIGHT_RIG.fill, enabled: true } }).lights).toHaveLength(2);
  });

  it('leaves only even ambient light when the key light is switched off', () => {
    const off = field({ ...LIGHT_RIG, key: { ...CLOSE, enabled: false } });
    const [key] = lightsAt(off, CENTER);
    expect(key.weight).toBe(0);
    expect(key.shade).toEqual(lightsAt(field({ ...LIGHT_RIG, key: CLOSE }), CENTER)[0].shade);
    expect(surface(off, LEFT)).toEqual(surface(off, CENTER));
  });

  it('refuses a rig whose colors cannot be read', () => {
    expect(lightField({ ...LIGHT_RIG, shadow: { ...LIGHT_RIG.shadow, color: '#zz' } }, stageOf(PANEL))).toBeNull();
  });

  it('lights the flat panel centre with the sum of its lights, scaled by exposure', () => {
    fc.assert(
      fc.property(RIGS, (sample) => {
        const scene = field({ ...rigOf({ ...sample, falloff: 0 }), highlights: 0 });
        const upward = Math.sin((sample.elevation * Math.PI) / 180);
        const direct = (sample.keyOn ? sample.keyIntensity : 0) + (sample.fillOn ? sample.fillIntensity : 0);
        const expected = 2 ** sample.exposure * (sample.ambientIntensity + direct * upward);
        expect(flatLuminance(scene) / expected).toBeCloseTo(1, 9);
      })
    );
  });

  it('darkens the scene when a light is switched off', () => {
    const lit = flatLuminance(field({ ...LIGHT_RIG, highlights: 0 }));
    const dark = flatLuminance(field({ ...LIGHT_RIG, highlights: 0, key: { ...LIGHT_RIG.key, enabled: false } }));
    expect(dark).toBeLessThan(lit);
  });

  it('treats a light color as hue only', () => {
    const grey = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, color: '#808080' } });
    const white = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, color: '#ffffff' } });
    expect(surface(grey, LEFT)).toEqual(surface(white, LEFT).map((value) => expect.closeTo(value, 12)));
    expect(lightsAt(grey, LEFT)[0].color).toEqual(
      lightsAt(white, LEFT)[0].color.map((value) => expect.closeTo(value, 12))
    );
  });

  it('paints highlights in the authored light color', () => {
    const [main] = lightsAt(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, color: '#f0f2ee' } }), CENTER);
    expect(main.color.map(level)).toEqual(parseColor('#f0f2ee')?.slice(0, 3).map(level));
  });
});

describe('lightsAt', () => {
  it('shades every part the same way under a far light', () => {
    const far = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, distance: 100 } });
    const [left] = lightsAt(far, LEFT);
    const [right] = lightsAt(far, RIGHT);
    expect(Math.abs(left.shadeAngle - right.shadeAngle)).toBeLessThan(4);
    expect(Math.abs(left.slope / right.slope - 1)).toBeLessThan(0.1);
  });

  it('points shadows away from a close light', () => {
    const close = field({ ...LIGHT_RIG, key: CLOSE });
    const [left] = lightsAt(close, LEFT);
    const [right] = lightsAt(close, RIGHT);
    expect(left.shade[0]).toBeLessThan(-0.9);
    expect(right.shade[0]).toBeGreaterThan(0.9);
  });

  it('lengthens shadows farther from a close light and as the light drops', () => {
    const close = field({ ...LIGHT_RIG, key: CLOSE });
    expect(lightsAt(close, RIGHT)[0].slope).toBeGreaterThan(lightsAt(close, CENTER)[0].slope);
    const slopes = [15, 30, 45, 60, 75, 90].map(
      (elevation) => lightsAt(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, elevation } }), CENTER)[0].slope
    );
    for (let index = 1; index < slopes.length; index++) expect(slopes[index]).toBeLessThan(slopes[index - 1]);
    expect(slopes.at(-1)).toBeCloseTo(0, 9);
  });

  it('gives the authored light exactly the painted weights at the stage centre', () => {
    const [key] = lightsAt(field(AUTHORED_RIG), CENTER);
    expect([key.weight, key.slope, key.penumbra]).toEqual([1, 1, 1].map((value) => expect.closeTo(value, 9)));
  });

  it('weakens highlights and shadows together as the ambient light rises', () => {
    const weight = (intensity: number) =>
      lightsAt(field({ ...AUTHORED_RIG, ambient: { ...AUTHORED_RIG.ambient, intensity } }), CENTER)[0].weight;
    expect(weight(0)).toBeCloseTo(1 / 0.6, 9);
    expect(weight(0.1)).toBeGreaterThan(weight(0.4));
    expect(weight(1.6)).toBeLessThan(weight(0.4));
  });

  it('keeps every part within a bounded share of the light', () => {
    fc.assert(
      fc.property(RIGS, fc.integer({ min: 0, max: PANEL_POINTS.length - 1 }), (sample, index) => {
        const lights = lightsAt(field(rigOf(sample)), PANEL_POINTS[index]);
        const total = lights.reduce((sum, light) => sum + light.weight, 0);
        expect(total).toBeGreaterThanOrEqual(0);
        expect(total).toBeLessThanOrEqual(1 / 0.6 + 1e-9);
      })
    );
  });

  it('keeps the lighting when the window and panel grow together', () => {
    const scaled = field(LIGHT_RIG, stageOf(scaledBox(PANEL, 2)));
    const original = lightsAt(field(LIGHT_RIG), RIGHT);
    const grown = lightsAt(scaled, [RIGHT[0] * 2, RIGHT[1] * 2, 0]);
    expect(weights(grown[0])).toEqual(weights(original[0]).map((value) => expect.closeTo(value, 9)));
  });
});

describe('surfaceColor', () => {
  it('doubles the light on the panel for every stop of exposure', () => {
    const at = (exposure: number) => luminanceOf(surface(field({ ...LIGHT_RIG, exposure, highlights: 0 }), CENTER));
    expect(at(0.5) / at(-0.5)).toBeCloseTo(2, 9);
    for (const point of [LEFT, CENTER, RIGHT]) {
      const dim = surface(field({ ...LIGHT_RIG, exposure: -0.5 }), point);
      const bright = surface(field({ ...LIGHT_RIG, exposure: 0.5 }), point);
      for (const channel of [0, 1, 2]) expect(bright[channel]).toBeGreaterThan(dim[channel]);
    }
  });

  it('keeps the panel centre as bright wherever the key light turns and however large or far it is', () => {
    const centre = (key: Partial<Light>) =>
      surface(field({ ...AUTHORED_RIG, highlights: 0, key: { ...AUTHORED_RIG.key, ...key } }), CENTER);
    const reference = centre({});
    for (const key of [{ angle: 120 }, { size: 80 }, { distance: 3 }]) {
      expect(centre(key)).toEqual(reference.map((value) => expect.closeTo(value, 9)));
    }
  });

  it('keeps the panel edge nearest a light and dims it by the falloff in stops at the farthest corner', () => {
    const nearEdge: Point = [PANEL.x, CENTER[1], 0];
    const farCorner: Point = [PANEL.x + PANEL.width, PANEL.y, 0];
    for (const elevation of [20, 45, 70]) {
      for (const falloff of [0.5, 1, 2]) {
        const scene = (amount: number) =>
          field({
            ...AUTHORED_RIG,
            ambient: { ...AUTHORED_RIG.ambient, intensity: 0 },
            highlights: 0,
            key: { ...AUTHORED_RIG.key, angle: -90, elevation, falloff: amount },
          });
        const ratio = (point: Point) =>
          luminanceOf(surface(scene(falloff), point)) / luminanceOf(surface(scene(0), point));
        expect(ratio(nearEdge)).toBeCloseTo(1, 9);
        expect(Math.log2(ratio(farCorner))).toBeCloseTo(-falloff, 6);
      }
    }
  });

  it('never brightens the panel as falloff rises', () => {
    const at = (falloff: number) => field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, falloff } });
    for (const point of PANEL_POINTS) {
      const steep = surface(at(2), point);
      const even = surface(at(0), point);
      for (const channel of [0, 1, 2]) expect(steep[channel]).toBeLessThanOrEqual(even[channel] + 1e-12);
    }
  });

  it('flattens the light as the ambient light rises', () => {
    const spread = (intensity: number) => {
      const scene = field({
        ...LIGHT_RIG,
        ambient: { ...LIGHT_RIG.ambient, intensity },
        key: { ...CLOSE, intensity: 0.5, falloff: 1 },
      });
      return surface(scene, CENTER)[1] / surface(scene, RIGHT)[1];
    };
    expect(spread(0.1)).toBeGreaterThan(spread(0.4));
    expect(spread(0.4)).toBeGreaterThan(spread(1.6));
  });

  it('rolls a blown-out highlight toward white without shifting its hue', () => {
    const levels = [1, 2, 4].map((exposure) => surface(field({ ...LIGHT_RIG, exposure }), CENTER)[1]);
    expect(levels[1]).toBeGreaterThan(levels[0]);
    expect(levels[2]).toBeGreaterThan(levels[1]);
    expect(levels[2]).toBeLessThan(1);
    const [red, green, blue] = surfaceColor(field({ ...LIGHT_RIG, exposure: 2 }), [0.9, 0.45, 0.15], MATTE, CENTER);
    expect(red).toBeGreaterThan(green);
    expect(green).toBeGreaterThan(blue);
  });

  it('keeps the panel short of pure white wherever the key light goes', () => {
    for (let angle = -180; angle < 180; angle += 15) {
      for (const elevation of [15, 30, 45, 60, 75, 90]) {
        expect(brightest(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, angle, elevation } }))).toBeLessThan(0.99);
      }
    }
  });

  it('softens the highlight as the key light grows larger', () => {
    const peak = (size: number) =>
      panelColor(field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, elevation: 90, size } }), CENTER)[1];
    expect(peak(10)).toBeLessThan(peak(2));
    expect(peak(40)).toBeLessThan(peak(10));
  });

  it('keeps the panel centre as bright however metallic the finish', () => {
    const centre = (metal: number) => surfaceColor(field(LIGHT_RIG), GREY, { roughness: 0.45, metal }, CENTER);
    for (const metal of [0.25, 0.5, 1]) {
      expect(centre(metal)).toEqual(centre(0).map((value) => expect.closeTo(value, 9)));
    }
  });

  it('pools a metal sheen on the side of the panel toward the light', () => {
    const scene = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, angle: -90 } });
    const sheen = (point: Point) =>
      luminanceOf(surfaceColor(scene, GREY, { roughness: 0.45, metal: 1 }, point)) /
      luminanceOf(surfaceColor(scene, GREY, { roughness: 0.45, metal: 0 }, point));
    expect(sheen(LEFT)).toBeGreaterThan(1);
    expect(sheen(RIGHT)).toBeLessThan(1);
  });

  it('softens the highlight on a rougher finish', () => {
    const scene = field({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, elevation: 90 } });
    const peak = (roughness: number) => surfaceColor(scene, GREY, { roughness, metal: 0 }, CENTER)[1];
    expect(peak(0.5)).toBeLessThan(peak(0.3));
    expect(peak(1)).toBeLessThan(peak(0.5));
  });

  it('scales the specular highlight with the highlights setting', () => {
    const peak = (highlights: number) =>
      panelColor(field({ ...LIGHT_RIG, highlights, key: { ...LIGHT_RIG.key, elevation: 90 } }), CENTER)[1];
    expect(peak(1)).toBeGreaterThan(peak(0));
    expect(peak(2)).toBeGreaterThan(peak(1));
  });

  it('keeps the lighting when the window and panel grow together', () => {
    const grown = surface(field(LIGHT_RIG, stageOf(scaledBox(PANEL, 3))), [RIGHT[0] * 3, RIGHT[1] * 3, 0]);
    const original = surface(field(LIGHT_RIG), RIGHT);
    expect(grown).toEqual(original.map((value) => expect.closeTo(value, 9)));
  });
});

describe('mixOklab', () => {
  it('matches the pixels Chrome renders for color-mix(in oklab)', () => {
    expect(mixedLevels('#e76026', 0.6)).toEqual([252, 194, 173]);
    expect(mixedLevels('#171916', 0.09)).toEqual([40, 42, 39]);
  });

  it('mixes Display P3 colors the way OKLab interpolation does', () => {
    for (const amount of [0.25, 0.5, 0.75]) {
      const { r, g, b } = toP3(interpolate([p3(P3_RED_ORANGE), p3(P3_SKY_BLUE)], 'oklab')(amount));
      expect(mixOklab(P3_RED_ORANGE, P3_SKY_BLUE, amount)).toEqual([r, g, b].map((value) => expect.closeTo(value, 6)));
    }
  });
});

type RigSample = {
  exposure: number;
  keyIntensity: number;
  fillIntensity: number;
  ambientIntensity: number;
  keyOn: boolean;
  fillOn: boolean;
  angle: number;
  elevation: number;
  size: number;
  distance: number;
  falloff: number;
  keyColor: Color;
  ambientColor: Color;
};

function rigOf(sample: RigSample): LightRigSettings {
  const light = {
    angle: sample.angle,
    elevation: sample.elevation,
    size: sample.size,
    distance: sample.distance,
    falloff: sample.falloff,
  };
  return {
    ...LIGHT_RIG,
    exposure: sample.exposure,
    key: { ...LIGHT_RIG.key, ...light, enabled: sample.keyOn, intensity: sample.keyIntensity, color: sample.keyColor },
    fill: {
      ...LIGHT_RIG.fill,
      ...light,
      enabled: sample.fillOn,
      intensity: sample.fillIntensity,
      angle: sample.angle + 150,
    },
    ambient: { intensity: sample.ambientIntensity, color: sample.ambientColor },
  };
}

function field(settings: LightRigSettings, stage = stageOf(PANEL)): LightField {
  const resolved = lightField(settings, stage);
  if (resolved === null) throw new Error('unreadable rig');
  return resolved;
}

function surface(scene: LightField, point: Point): Rgb {
  return surfaceColor(scene, GREY, GREY_FINISH, point);
}

function flatLuminance(scene: LightField): number {
  const albedo = luminanceOf(FAINT_GREY);
  return luminanceOf(surfaceColor(scene, FAINT_GREY, MATTE, CENTER)) / albedo;
}

function luminanceOf(color: Rgb): number {
  const linear = linearRgb(color);
  return LUMINANCE[0] * linear[0] + LUMINANCE[1] * linear[1] + LUMINANCE[2] * linear[2];
}

function panelColor(scene: LightField, point: Point): Rgb {
  const albedo = parseColor(SURFACE_MATERIAL.color);
  if (albedo === null) throw new Error('unreadable surface color');
  return surfaceColor(scene, [albedo[0], albedo[1], albedo[2]], SURFACE_MATERIAL, point);
}

function brightest(scene: LightField): number {
  return Math.max(...[CENTER, ...PANEL_POINTS].flatMap((point) => panelColor(scene, point)));
}

function weights(light: LocalLight): number[] {
  return [...light.toward, light.slope, light.penumbra, light.weight];
}

function scaledBox(box: CssBox, by: number): CssBox {
  return { x: box.x * by, y: box.y * by, width: box.width * by, height: box.height * by };
}

function mixedLevels(color: Color, towardWhite: number): number[] {
  const parsed = parseColor(color);
  if (parsed === null) throw new Error('unreadable color');
  const [r, g, b] = mixOklab([parsed[0], parsed[1], parsed[2]], [1, 1, 1], towardWhite);
  const srgb = toSrgb(p3([r, g, b]));
  return [srgb.r, srgb.g, srgb.b].map(level);
}

function p3([r, g, b]: Rgb): P3 {
  return { mode: 'p3', r, g, b };
}

function level(channel: number): number {
  return Math.round(channel * 255);
}
