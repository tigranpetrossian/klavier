'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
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

type DragState = { x: number; y: number; raw: number };

function Knob(props: KnobProps) {
  const { value, onValueChange, min = 0, max = 1, step = 0.01, defaultValue } = props;
  const { size = KNOB_DEFAULT_SIZE, scale = 'none', disabled = false } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [keyAdjusted, setKeyAdjusted] = useState(false);
  const turn = normalize(value, min, max);
  const { root } = useCanvasPart({ kind: 'knob', turn, scale, sweep: KNOB_SWEEP_DEGREES, dots: KNOB_DOT_COUNT });

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setKeyAdjusted(false);
    inputRef.current?.focus({ preventScroll: true, focusVisible: false });
    drag.current = { x: event.clientX, y: event.clientY, raw: value };
    setDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const last = drag.current;
    if (last === null) return;
    const travel = dragTravel(last, event) * (event.shiftKey ? KNOB_FINE_FACTOR : 1);
    const raw = last.raw + travel * (max - min);
    drag.current = { x: event.clientX, y: event.clientY, raw: clamp(raw, min, max) };
    const next = snapToStep(raw, min, max, step);
    if (next !== value) onValueChange(next);
  };

  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const markKeyAdjust = (event: KeyboardEvent<HTMLInputElement>) => {
    if (KNOB_ADJUST_KEYS.has(event.key)) setKeyAdjusted(true);
  };

  const resetToDefault = () => {
    if (disabled || defaultValue === undefined || defaultValue === value) return;
    onValueChange(defaultValue);
  };

  return (
    <div
      ref={root}
      className={classNames('hw-Knob', props.className)}
      data-dragging={dragging ? '' : undefined}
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

function dragTravel(last: DragState, event: PointerEvent): number {
  return (last.y - event.clientY + event.clientX - last.x) / KNOB_DRAG_DISTANCE;
}

export { Knob };
export type { KnobProps, KnobScale };
