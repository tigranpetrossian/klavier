import { Slider, ValueField } from 'figma-kit';
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { BIG_NUDGE_FACTOR, numericDisplay } from './numeric-display';
import { useFieldName } from './row';
import { sliderTravel, type SliderCurve } from './slider-curve';

export type SliderFieldProps = {
  value: number;
  onValueChange(value: number): void;
  onReset?(): void;
  min: number;
  max: number;
  step?: number;
  scale?: number;
  precision?: number;
  suffix?: string;
  allowedUnits?: string[];
  curve?: SliderCurve;
  icon?: ReactNode;
  disabled?: boolean;
  'aria-label'?: string;
};

const DEFAULT_STEP = 1;
const DEFAULT_SCALE = 1;
const THUMB_SELECTOR = '.fp-SliderThumb';
const KEY_STEPS: ReadonlyMap<string, number> = new Map([
  ['ArrowRight', 1],
  ['ArrowUp', 1],
  ['ArrowLeft', -1],
  ['ArrowDown', -1],
  ['PageUp', BIG_NUDGE_FACTOR],
  ['PageDown', -BIG_NUDGE_FACTOR],
]);
const ARROW_KEY = /^Arrow/;

export function SliderField(props: SliderFieldProps) {
  const { value, onValueChange, onReset, min, max, step = DEFAULT_STEP, scale = DEFAULT_SCALE } = props;
  const { suffix, allowedUnits, icon, disabled, curve = 'linear' } = props;
  const name = useFieldName(props['aria-label']);
  const display = numericDisplay(step, scale, props.precision);
  const travel = sliderTravel(curve, min, max, step);
  const pressedThumb = useRef(false);
  const resetOnThumb = () => {
    if (!onReset || !pressedThumb.current) return;
    onReset();
  };
  const nudgeOnKey = (event: KeyboardEvent) => {
    const steps = disabled ? null : keySteps(event);
    if (steps === null) return;
    event.preventDefault();
    onValueChange(travel.nudge(value, steps));
  };
  return (
    <ValueField.Multi className="tuner-SliderField" disabled={disabled}>
      <Slider
        {...name}
        size="small"
        min={travel.min}
        max={travel.max}
        step={travel.step}
        rangeAnchor={spansZero(travel.min, travel.max) ? 0 : undefined}
        value={[travel.toPosition(value)]}
        onValueChange={([next = travel.toPosition(value)]) => onValueChange(travel.toValue(next))}
        onKeyDownCapture={nudgeOnKey}
        onPointerDownCapture={(event: PointerEvent) => {
          pressedThumb.current = isThumb(event.target);
        }}
        onDoubleClick={resetOnThumb}
      />
      <ValueField.Root>
        <ValueField.Scrubber />
        <ValueField.Numeric
          {...name}
          value={value}
          onChange={onValueChange}
          min={min}
          max={max}
          scale={scale}
          suffix={suffix}
          allowedUnits={allowedUnits}
          {...display}
        />
        {icon !== undefined && <ValueField.Label>{icon}</ValueField.Label>}
      </ValueField.Root>
    </ValueField.Multi>
  );
}

function keySteps(event: KeyboardEvent): number | null {
  const steps = KEY_STEPS.get(event.key);
  if (steps === undefined) return null;
  return event.shiftKey && ARROW_KEY.test(event.key) ? steps * BIG_NUDGE_FACTOR : steps;
}

function spansZero(min: number, max: number): boolean {
  return min < 0 && max > 0;
}

function isThumb(target: EventTarget): boolean {
  return target instanceof Element && target.closest(THUMB_SELECTOR) !== null;
}
