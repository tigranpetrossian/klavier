import { describe, expect, it } from 'vitest';
import { lightField, mixOklab } from './light-model';
import { LIGHT_RIG, resolveRig, type LightRigSettings } from './light-rig';

const MAIN_ONLY: LightRigSettings = {
  ...LIGHT_RIG,
  key: { ...LIGHT_RIG.key, enabled: false },
  ambient: { ...LIGHT_RIG.ambient, intensity: 0 },
};

describe('lightField', () => {
  it('lights the default rig from one main light that casts every shadow', () => {
    const field = lightField(resolveRig(LIGHT_RIG));
    expect(field?.terms).toHaveLength(1);
    expect(field?.terms[0]).toMatchObject({ angle: -55, shadeAngle: 125, share: 1, elevation: 1 });
    expect(field?.ambient).toBeNull();
  });

  it('points toward the light the way the CSS light vector did', () => {
    const [main] = lightField(resolveRig(LIGHT_RIG))?.terms ?? [];
    const radians = (-55 * Math.PI) / 180;
    expect(main?.toward[0]).toBeCloseTo(Math.sin(radians), 12);
    expect(main?.toward[1]).toBeCloseTo(-Math.cos(radians), 12);
    expect(main?.shade[0]).toBeCloseTo(-Math.sin(radians), 12);
    expect(main?.shade[1]).toBeCloseTo(Math.cos(radians), 12);
  });

  it('gives the default settings the same field as a main light alone', () => {
    const variedButOff: LightRigSettings = {
      ...LIGHT_RIG,
      key: { enabled: false, angle: 123, elevation: 2, intensity: 0.9, color: '#ff0000' },
      ambient: { intensity: 0, color: '#00ff00', occlusion: 0.9 },
    };
    const mainOnly = lightField(resolveRig(MAIN_ONLY));
    expect(lightField(resolveRig(LIGHT_RIG))).toEqual(mainOnly);
    expect(lightField(resolveRig(variedButOff))).toEqual(mainOnly);
  });

  it('shares shadows across lights so added light fills them', () => {
    const field = lightField(
      resolveRig({
        ...LIGHT_RIG,
        key: { ...LIGHT_RIG.key, enabled: true, intensity: 0.5 },
        ambient: { ...LIGHT_RIG.ambient, intensity: 0.5 },
      })
    );
    expect(field?.terms.map((term) => term.share)).toEqual([0.5, 0.25]);
    expect(field?.ambient?.occlusion).toBeCloseTo(LIGHT_RIG.ambient.occlusion * 0.5, 12);
  });

  it('refuses a rig whose colors cannot be read', () => {
    expect(lightField(resolveRig({ ...LIGHT_RIG, shadow: { color: '#zz', strength: 1 } }))).toBeNull();
  });
});

describe('mixOklab', () => {
  it('matches the pixels Chrome renders for color-mix(in oklab)', () => {
    expect(mixedLevels([0xe7, 0x60, 0x26], 0.6)).toEqual([252, 194, 173]);
    expect(mixedLevels([0x17, 0x19, 0x16], 0.09)).toEqual([40, 42, 39]);
  });
});

function mixedLevels(levels: readonly [number, number, number], towardWhite: number): number[] {
  const [red, green, blue] = levels.map((level) => level / 255);
  return mixOklab([red, green, blue], [1, 1, 1], towardWhite).map((channel) => Math.round(channel * 255));
}
