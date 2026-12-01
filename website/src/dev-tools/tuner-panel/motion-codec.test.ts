import { describe, expect, it } from 'vitest';
import { motionCodec } from './motion-codec';
import type { Animation } from '@/lib/tuner/animation';

const PRESS = ['pressMotion'];
const MATERIAL = { press: 2, pressMotion: { duration: 90, easing: [0, 0, 0.58, 1] } };

describe('motionCodec', () => {
  it('reads a tween as an easing animation without delay', () => {
    expect(motionCodec(PRESS).parse(MATERIAL)).toEqual({
      type: 'easing',
      duration: 90,
      bezier: [0, 0, 0.58, 1],
      delay: 0,
    });
  });

  it('writes an easing back as a tween with whole milliseconds, keeping the rest of the record', () => {
    const animation: Animation = { type: 'easing', duration: 120.4, bezier: [0.42, 0, 1, 1], delay: 0 };

    expect(motionCodec(PRESS).format(animation, MATERIAL)).toEqual({
      press: 2,
      pressMotion: { duration: 120, easing: [0.42, 0, 1, 1] },
    });
  });

  it('writes a spring as the closest easing', () => {
    const spring: Animation = { type: 'spring', stiffness: 400, damping: 30, mass: 1, delay: 0 };

    const written = motionCodec(PRESS).format(spring, MATERIAL);

    expect(motionCodec(PRESS).parse(written)?.type).toBe('easing');
  });

  it('accepts only a record with a tween at its path', () => {
    const codec = motionCodec(PRESS);

    expect(codec.check(MATERIAL)).toBe(true);
    expect(codec.check({ pressMotion: { duration: 90, easing: [0, 0, 1] } })).toBe(false);
    expect(codec.check({ pressMotion: 'ease' })).toBe(false);
    expect(codec.check(null)).toBe(false);
  });

  it('hands out one codec per path', () => {
    expect(motionCodec(['fadeMotion'])).toBe(motionCodec(['fadeMotion']));
  });
});
