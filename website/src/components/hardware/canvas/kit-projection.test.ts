import { describe, expect, it } from 'vitest';
import { projectKit, projectShade } from './kit-projection';
import { LIGHT_RIG, type LightRigSettings } from './light-rig';
import { readKitMaterials } from './materials';
import type { Color } from '@/lib/tuner/tunable';

const AUTHORED_RIG: LightRigSettings = {
  ...LIGHT_RIG,
  exposure: 0,
  highlights: 1,
  shadows: 1,
  key: {
    ...LIGHT_RIG.key,
    enabled: true,
    intensity: 0.6 * Math.SQRT2,
    angle: -55,
    elevation: 45,
    size: 20,
    distance: 20,
    falloff: 0,
    color: '#f0f2ee',
  },
  fill: { ...LIGHT_RIG.fill, enabled: false },
  ambient: { intensity: 0.4, color: '#f0f2ee' },
  shadow: { ...LIGHT_RIG.shadow, color: '#343632' },
};

describe('projectKit', () => {
  it('projects the key light shade and one flat color per material for the lights-off look', () => {
    const materials = readKitMaterials();
    const projection = projectKit({
      rig: { ...LIGHT_RIG, key: { ...LIGHT_RIG.key, angle: 90 }, shadow: { ...LIGHT_RIG.shadow, color: '#010203' } },
      materials,
    });
    expect(Number(projection['--shade-x'])).toBeCloseTo(-1, 12);
    expect(projection).toMatchObject({ '--flat-edge': '#010203', '--flat-recess': materials.recess.floor });
  });

  it('follows the main light for glyph shade and glyph highlight color', () => {
    const materials = readKitMaterials();
    const soloFill = projectKit({
      rig: {
        ...LIGHT_RIG,
        key: { ...LIGHT_RIG.key, enabled: false },
        fill: { ...LIGHT_RIG.fill, enabled: true, angle: 90 },
      },
      materials,
    });
    const glint = (color: Color) =>
      projectKit({ rig: { ...LIGHT_RIG, key: { ...LIGHT_RIG.key, color } }, materials })['--glyph-highlight'];
    expect(Number(soloFill['--shade-x'])).toBeCloseTo(-1, 9);
    expect(glint('#808080')).toBe(glint('#ffffff'));
  });

  it('brightens the flat colors with exposure', () => {
    const materials = readKitMaterials();
    const flat = (exposure: number) => projectKit({ rig: { ...LIGHT_RIG, exposure }, materials })['--flat-surface'];
    expect(level(flat(0.5))).toBeGreaterThan(level(flat(-0.5)));
  });

  it('keeps the calibrated flat colors and the baseline glyph strength under the authored light', () => {
    const projection = projectKit({ rig: AUTHORED_RIG, materials: readKitMaterials() });
    expect(projection).toMatchObject({
      '--flat-surface': '#84887d',
      '--flat-key': '#c7c1bd',
      '--flat-knob': '#b5b0aa',
      '--flat-slider': '#c3beb8',
      '--glyph-shadow': 'rgb(from #343632 r g b / 0.1400)',
      '--glyph-highlight': 'rgb(from #f0f2ee r g b / 0.4000)',
    });
  });
});

describe('projectShade', () => {
  it('points glyph shadows away from the light the way the CSS shade vector did', () => {
    const shade = projectShade(-16);
    const radians = (-16 * Math.PI) / 180;
    expect(Number(shade['--shade-x'])).toBeCloseTo(-Math.sin(radians), 5);
    expect(Number(shade['--shade-y'])).toBeCloseTo(Math.cos(radians), 5);
  });

  it('prints the same text when platforms disagree on the last bit of a cosine', () => {
    const exact = projectShade(-55);
    const nudged = projectShade(-55 + 1e-13);
    expect(nudged).toEqual(exact);
  });
});

function level(color: string | undefined): number {
  return Number.parseInt(color?.slice(1, 3) ?? '0', 16);
}
