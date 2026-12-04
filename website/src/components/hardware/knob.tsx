'use client';

import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { classNames } from './class-names';
import { useCanvasPart } from './canvas/use-canvas-part';
import { clamp, normalize, snapToStep } from './number-range';
import { tunable } from '@/lib/tuner/tunable';
import './surface.css';
import './knob.css';

const KNOB_SWEEP_DEGREES = tunable('knob.sweepDegrees', 270);
const KNOB_DRAG_DISTANCE = tunable('knob.dragDistance', 180);
const KNOB_FINE_FACTOR = tunable('knob.fineFactor', 0.2);
const KNOB_DEFAULT_SIZE = 88;
const KNOB_DOT_COUNT = 11;
const KNOB_ADJUST_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);
const DEGREES_PER_RADIAN = 180 / Math.PI;

type KnobScale = 'none' | 'arc' | 'dots' | 'lit-dots';

type KnobProps = {
  value: number;
  onValueChange(value: number): void;
  'aria-label': string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  size?: number;
  scale?: KnobScale;
  disabled?: boolean;
  className?: string;
};

type KnobDrag = { kind: 'knob'; x: number; y: number; raw: number } | { kind: 'scale'; turn: number };

type PointerSpot = { angle: number; beyondKnob: boolean };

function Knob(props: KnobProps) {
  const { value, onValueChange, min = 0, max = 1, step = 0.01, defaultValue } = props;
  const { size = KNOB_DEFAULT_SIZE, scale = 'none', disabled = false } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useRef<KnobDrag | null>(null);
  const [keyAdjusted, setKeyAdjusted] = useState(false);
  const turn = normalize(value, min, max);
  const { root } = useCanvasPart({ kind: 'knob', turn, scale, sweep: KNOB_SWEEP_DEGREES, dots: KNOB_DOT_COUNT });

  const commit = (raw: number) => {
    const next = snapToStep(raw, min, max, step);
    if (next !== value) onValueChange(next);
  };

  const valueAtTurn = (at: number) => min + at * (max - min);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setKeyAdjusted(false);
    inputRef.current?.focus({ preventScroll: true, focusVisible: false });
    const spot = spotOf(event);
    if (scale === 'none' || !spot.beyondKnob) {
      drag.current = { kind: 'knob', x: event.clientX, y: event.clientY, raw: value };
      return;
    }
    const pressed = pressedTurn(spot.angle, KNOB_SWEEP_DEGREES);
    drag.current = { kind: 'scale', turn: pressed };
    commit(valueAtTurn(pressed));
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const last = drag.current;
    if (last === null) return;
    if (last.kind === 'scale') {
      const dragged = draggedTurn(spotOf(event).angle, KNOB_SWEEP_DEGREES, last.turn);
      drag.current = { kind: 'scale', turn: dragged };
      commit(valueAtTurn(dragged));
      return;
    }
    const travel = dragTravel(last, event) * (event.shiftKey ? KNOB_FINE_FACTOR : 1);
    const raw = last.raw + travel * (max - min);
    drag.current = { kind: 'knob', x: event.clientX, y: event.clientY, raw: clamp(raw, min, max) };
    commit(raw);
  };

  const endDrag = () => {
    drag.current = null;
  };

  const markKeyAdjust = (event: KeyboardEvent<HTMLInputElement>) => {
    if (KNOB_ADJUST_KEYS.has(event.key)) setKeyAdjusted(true);
  };

  const resetToDefault = (event: MouseEvent<HTMLDivElement>) => {
    if (disabled || defaultValue === undefined || defaultValue === value || spotOf(event).beyondKnob) return;
    onValueChange(defaultValue);
  };

  return (
    <div
      ref={root}
      className={classNames('hw-Knob', props.className)}
      data-scale={scale === 'none' ? undefined : scale}
      data-disabled={disabled ? '' : undefined}
      data-key-adjusted={keyAdjusted ? '' : undefined}
      style={{ '--size': `${size}px` }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={resetToDefault}
    >
      <input
        ref={inputRef}
        className="hw-KnobInput"
        type="range"
        aria-label={props['aria-label']}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onKeyDown={markKeyAdjust}
        onChange={(event) => onValueChange(event.target.valueAsNumber)}
      />
    </div>
  );
}

function dragTravel(last: { x: number; y: number }, event: PointerEvent): number {
  return (last.y - event.clientY + event.clientX - last.x) / KNOB_DRAG_DISTANCE;
}

function spotOf(event: MouseEvent<HTMLElement>): PointerSpot {
  const box = event.currentTarget.getBoundingClientRect();
  const dx = event.clientX - (box.left + box.width / 2);
  const dy = event.clientY - (box.top + box.height / 2);
  return { angle: Math.atan2(dx, -dy) * DEGREES_PER_RADIAN, beyondKnob: Math.hypot(dx, dy) > box.width / 2 };
}

function pressedTurn(angle: number, sweep: number): number {
  return turnOnScale(angle, sweep) ?? (angle < 0 ? 0 : 1);
}

function draggedTurn(angle: number, sweep: number, previous: number): number {
  return turnOnScale(angle, sweep) ?? Math.round(previous);
}

function turnOnScale(angle: number, sweep: number): number | null {
  const half = sweep / 2;
  return Math.abs(angle) <= half ? (angle + half) / sweep : null;
}

export { Knob };
export type { KnobProps, KnobScale };
