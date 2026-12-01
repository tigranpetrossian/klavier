import { isNumber, isRecord, valueAt, withValueAt, type PlainRecord } from './record-fields';
import type { Tween } from '@/components/hardware/canvas/part-motion';
import { convertAnimation, type Animation, type EasingAnimation } from '@/lib/tuner/animation';
import type { ConstantCodec } from '@/lib/tuner/react';

type MotionCodec = ConstantCodec<PlainRecord, Animation>;

const BEZIER_POINTS = 4;
const CODECS = new Map<string, MotionCodec>();

export const FALLBACK_MOTION: Animation = { type: 'easing', duration: 0, bezier: [0, 0, 1, 1], delay: 0 };

export function motionCodec(path: readonly string[]): MotionCodec {
  const key = path.join('.');
  const known = CODECS.get(key);
  if (known !== undefined) return known;
  const codec = tweenCodec(path);
  CODECS.set(key, codec);
  return codec;
}

function tweenCodec(path: readonly string[]): MotionCodec {
  return {
    check: (value): value is PlainRecord => isRecord(value) && isTween(valueAt(value, path)),
    parse: (record) => {
      const tween = valueAt(record, path);
      return isTween(tween) ? animationOf(tween) : null;
    },
    format: (animation, current) => {
      const eased = easingOf(animation);
      return eased === null ? current : withValueAt(current, path, tweenOf(eased));
    },
  };
}

function animationOf({ duration, easing: [x1, y1, x2, y2] }: Tween): Animation {
  return { type: 'easing', duration, bezier: [x1, y1, x2, y2], delay: 0 };
}

function tweenOf({ duration, bezier }: EasingAnimation): Tween {
  return { duration: Math.round(duration), easing: bezier };
}

function easingOf(animation: Animation): EasingAnimation | null {
  if (animation.type === 'easing') return animation;
  const converted = convertAnimation(animation, 'easing');
  return converted.type === 'easing' ? converted : null;
}

function isTween(value: unknown): value is Tween {
  if (!isRecord(value) || !isNumber(value.duration)) return false;
  const { easing } = value;
  return Array.isArray(easing) && easing.length === BEZIER_POINTS && easing.every(isNumber);
}
