import { describe, expect, it } from 'vitest';
import { projectKit, projectShade } from './kit-projection';
import { LIGHT_RIG } from './light-rig';
import { readKitMaterials } from './materials';

describe('projectKit', () => {
  it('projects the rest shade and one flat colour per material for the lights-off look', () => {
    const materials = readKitMaterials();
    const projection = projectKit({
      rig: { ...LIGHT_RIG, main: { ...LIGHT_RIG.main, angle: 90 }, shadow: { color: '#010203', strength: 1 } },
      materials: { ...materials, surface: { ...materials.surface, base: '#123456' } },
    });
    expect(Number(projection['--shade-x'])).toBeCloseTo(-1, 12);
    expect(projection).toMatchObject({ '--flat-surface': '#123456', '--flat-edge': '#010203' });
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
