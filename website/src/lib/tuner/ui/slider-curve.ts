import { decimalsOf } from './numeric-display';

export type SliderCurve = 'linear' | 'log';

export type SliderTravel = {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  toPosition(value: number): number;
  toValue(position: number): number;
  nudge(value: number, steps: number): number;
};

const LOG_POSITION_STEP = 0.01;

export function sliderTravel(curve: SliderCurve, min: number, max: number, step: number): SliderTravel {
  const byStep = (value: number, steps: number) => clamp(roundToStep(value + steps * step, step, min), min, max);
  if (curve === 'linear' || min <= 0 || max <= min) {
    return { min, max, step, toPosition: (value) => value, toValue: (position) => position, nudge: byStep };
  }
  const span = Math.log(max / min);
  const toPosition = (value: number) => Math.log(clamp(value, min, max) / min) / span;
  const toValue = (position: number) =>
    clamp(roundToStep(min * Math.exp(clamp(position, 0, 1) * span), step, min), min, max);
  return {
    min: 0,
    max: 1,
    step: LOG_POSITION_STEP,
    toPosition,
    toValue,
    nudge: (value, steps) => {
      const moved = toValue(toPosition(value) + steps * LOG_POSITION_STEP);
      return moved === value ? byStep(value, Math.sign(steps)) : moved;
    },
  };
}

function roundToStep(value: number, step: number, origin: number): number {
  const nearest = origin + Math.round((value - origin) / step) * step;
  return Number(nearest.toFixed(Math.max(decimalsOf(step), decimalsOf(origin))));
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
