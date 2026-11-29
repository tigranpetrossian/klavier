import bezierEasing from 'bezier-easing';

type CubicBezier = readonly [x1: number, y1: number, x2: number, y2: number];

type Tween = { readonly duration: number; readonly easing: CubicBezier };

type Easing = (progress: number) => number;

type Motion = {
  readonly from: number;
  readonly to: number;
  readonly start: number;
  readonly duration: number;
  readonly ease: Easing;
};

function motionValue(motion: Motion, now: number): number {
  return motion.from + (motion.to - motion.from) * easedProgress(motion, now - motion.start);
}

function retarget(motion: Motion | undefined, to: number, now: number, tween: Tween): Motion {
  if (motion === undefined) return startMotion(to, to, now, tween);
  if (motion.to === to) return motion;
  return startMotion(motionValue(motion, now), to, now, tween);
}

function isMoving(motion: Motion, now: number): boolean {
  return motion.from !== motion.to && now - motion.start < motion.duration;
}

function startMotion(from: number, to: number, start: number, { duration, easing }: Tween): Motion {
  return { from, to, start, duration, ease: bezierEasing(...easing) };
}

function easedProgress(motion: Motion, elapsed: number): number {
  if (elapsed >= motion.duration) return 1;
  return elapsed <= 0 ? 0 : motion.ease(elapsed / motion.duration);
}

export { isMoving, motionValue, retarget };
export type { CubicBezier, Motion, Tween };
