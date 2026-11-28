import { describe, expect, it } from 'vitest';
import { LIGHT_RIG, resolveRig } from './light-rig';

describe('resolveRig', () => {
  it('leaves a disabled key light out of the lights', () => {
    expect(resolveRig(LIGHT_RIG).lights).toEqual([LIGHT_RIG.main]);
  });

  it('adds an enabled key light after the main light', () => {
    const { angle, elevation, intensity, color } = LIGHT_RIG.key;
    const rig = resolveRig({ ...LIGHT_RIG, key: { ...LIGHT_RIG.key, enabled: true } });
    expect(rig.lights).toEqual([LIGHT_RIG.main, { angle, elevation, intensity, color }]);
  });

  it('keeps the shared light settings', () => {
    const { ambient, shadow, highlight, sheen, lamp } = resolveRig(LIGHT_RIG);
    expect({ ambient, shadow, highlight, sheen, lamp }).toEqual({
      ambient: LIGHT_RIG.ambient,
      shadow: LIGHT_RIG.shadow,
      highlight: LIGHT_RIG.highlight,
      sheen: LIGHT_RIG.sheen,
      lamp: LIGHT_RIG.lamp,
    });
  });
});
