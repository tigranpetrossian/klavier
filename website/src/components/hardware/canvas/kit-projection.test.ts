import { describe, expect, it } from 'vitest';
import { projectKit, projectShade } from './kit-projection';
import { LIGHT_RIG } from './light-rig';
import { readKitMaterials } from './materials';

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

  it('brightens the flat colors as the key light grows stronger', () => {
    const materials = readKitMaterials();
    const flat = (intensity: number) =>
      projectKit({ rig: { ...LIGHT_RIG, key: { ...LIGHT_RIG.key, intensity } }, materials })['--flat-surface'];
    expect(level(flat(1.5))).toBeGreaterThan(level(flat(0.5)));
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
