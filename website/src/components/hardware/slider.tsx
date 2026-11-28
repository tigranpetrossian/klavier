'use client';

import { Slider as BaseSlider } from '@base-ui/react/slider';
import { classNames } from './class-names';
import { useCanvasPart } from './canvas/use-canvas-part';
import { clamp, normalize } from './number-range';
import './surface.css';
import './slider.css';

const SLIDER_DEFAULT_LENGTH = 168;
const SLIDER_DEFAULT_TICKS = 11;
const MAJOR_TICK_INTERVAL = 5;
const SLOT_PART = { kind: 'slider-slot' } as const;

type SliderOrientation = 'vertical' | 'horizontal';

type SliderProps = {
  value: number;
  onValueChange(value: number): void;
  'aria-label': string;
  min?: number;
  max?: number;
  step?: number;
  orientation?: SliderOrientation;
  length?: number;
  ticks?: number;
  fill?: boolean;
  meter?: number;
  disabled?: boolean;
  className?: string;
};

function Slider(props: SliderProps) {
  const { value, onValueChange, min = 0, max = 1, step = 0.01, orientation = 'vertical' } = props;
  const { length = SLIDER_DEFAULT_LENGTH, ticks = SLIDER_DEFAULT_TICKS, fill = false, meter, disabled } = props;
  const hasStrips = fill || meter !== undefined;
  const { root: slotRef } = useCanvasPart(SLOT_PART);
  const turn = normalize(value, min, max);
  const { root: thumbRef } = useCanvasPart({ kind: 'slider-thumb', orientation, turn });
  return (
    <BaseSlider.Root
      className={classNames('hw-Slider', props.className)}
      style={{ '--length': `${length}px` }}
      orientation={orientation}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === 'number') onValueChange(next);
      }}
    >
      <BaseSlider.Control className="hw-SliderControl">
        <BaseSlider.Track className="hw-SliderTrack">
          {tickPositions(ticks).map((tick) => (
            <SliderTick key={tick.at} at={tick.at} rank={tick.rank} />
          ))}
          <span ref={slotRef} className="hw-SliderSlot">
            {hasStrips && (
              <SliderStrips
                orientation={orientation}
                turn={turn}
                fill={fill}
                meter={meter === undefined ? null : clamp(meter, 0, 1)}
              />
            )}
          </span>
          <BaseSlider.Thumb ref={thumbRef} className="hw-SliderThumb" aria-label={props['aria-label']} />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}

type SliderStripsProps = { orientation: SliderOrientation; turn: number; fill: boolean; meter: number | null };

function SliderStrips({ orientation, turn, fill, meter }: SliderStripsProps) {
  const { root } = useCanvasPart({ kind: 'slider-strips', orientation, turn, fill, meter });
  return <span ref={root} className="hw-SliderStrips" />;
}

type Tick = { at: number; rank: 'major' | 'minor' };

function SliderTick({ at, rank }: Tick) {
  const { root } = useCanvasPart({ kind: 'slider-tick', rank });
  return <span ref={root} className="hw-SliderTick" data-rank={rank} style={{ '--at': at }} />;
}

function tickPositions(count: number): readonly Tick[] {
  if (count < 2) return [];
  return Array.from({ length: count }, (_, index) => ({
    at: index / (count - 1),
    rank: index % MAJOR_TICK_INTERVAL === 0 ? 'major' : 'minor',
  }));
}

export { Slider };
export type { SliderOrientation, SliderProps };
