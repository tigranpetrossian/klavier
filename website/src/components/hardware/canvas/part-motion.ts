import { animationDuration, animationProgress, type Animation } from '@/lib/tuner/animation';

type Motion = { readonly from: number; readonly to: number; readonly start: number; readonly animation: Animation };

function motionValue(motion: Motion, now: number): number {
  const elapsed = now - motion.start - motion.animation.delay;
  return motion.from + (motion.to - motion.from) * animationProgress(motion.animation, elapsed);
}

function retarget(motion: Motion | undefined, to: number, now: number, animation: Animation): Motion {
  if (motion === undefined) return { from: to, to, start: now, animation };
  if (motion.to === to) return motion;
  return { from: motionValue(motion, now), to, start: now, animation };
}

function isMoving(motion: Motion, now: number): boolean {
  return motion.from !== motion.to && now - motion.start < animationDuration(motion.animation) + motion.animation.delay;
}

export { isMoving, motionValue, retarget };
export type { Motion };
