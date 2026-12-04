import { describe, expect, it } from 'vitest';
import { projectKit, projectShade } from './kit-projection';
import { parseColor } from './kit-tokens';
import { LIGHT_RIG } from './light-rig';
import { readKitMaterials } from './materials';
import type { Color } from '@/lib/tuner/tunable';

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
  return parseColor(color ?? '')?.[0] ?? 0;
}
