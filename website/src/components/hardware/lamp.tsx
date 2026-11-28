'use client';

import { classNames } from './class-names';
import { useCanvasPart } from './canvas/use-canvas-part';
import './lamp.css';

type LampShape = 'pill' | 'round';

type LampProps = {
  on?: boolean;
  shape?: LampShape;
  className?: string;
};

function Lamp({ on = false, shape = 'pill', className }: LampProps) {
  const { root } = useCanvasPart({ kind: 'lamp', shape, on });
  return (
    <span
      ref={root}
      aria-hidden
      data-on={on ? '' : undefined}
      data-shape={shape}
      className={classNames('hw-Lamp', className)}
    />
  );
}

export { Lamp };
