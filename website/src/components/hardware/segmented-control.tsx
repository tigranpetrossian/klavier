'use client';

import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { useId, type ReactNode } from 'react';
import { classNames } from './class-names';
import { Lamp } from './lamp';
import type { SegmentSlot } from './canvas/canvas-registry';
import { useCanvasPart } from './canvas/use-canvas-part';
import './surface.css';
import './legend.css';
import './key.css';
import './segmented-control.css';

type SegmentOption<T extends string> = { value: T; label: ReactNode };

type SegmentedControlProps<T extends string> = {
  value: T;
  onValueChange(value: NoInfer<T>): void;
  options: readonly SegmentOption<T>[];
  'aria-label': string;
  lamps?: boolean;
  disabled?: boolean;
  className?: string;
};

function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  const { value, onValueChange, options, lamps = true, disabled, className } = props;
  const group = useId();
  const checked = options.findIndex((option) => option.value === value);
  const { root } = useCanvasPart({ kind: 'segmented', checked });
  return (
    <RadioGroup
      ref={root}
      className={classNames('hw-Segmented', className)}
      aria-label={props['aria-label']}
      value={value}
      disabled={disabled}
      onValueChange={onValueChange}
    >
      {options.map((option, index) => (
        <Segment
          key={option.value}
          value={option.value}
          slot={{ group, index, count: options.length }}
          checked={index === checked}
          lamp={lamps}
        >
          {option.label}
        </Segment>
      ))}
    </RadioGroup>
  );
}

type SegmentProps = {
  value: string;
  slot: SegmentSlot;
  checked: boolean;
  lamp: boolean;
  children: ReactNode;
};

function Segment({ value, slot, checked, lamp, children }: SegmentProps) {
  const { root } = useCanvasPart({ kind: 'key', shape: 'rect', latched: checked, segment: slot });
  return (
    <Radio.Root ref={root} value={value} className="hw-Key hw-Segment hw-LegendType">
      {lamp && <Lamp on={checked} />}
      {children}
    </Radio.Root>
  );
}

export { SegmentedControl };
export type { SegmentedControlProps, SegmentOption };
