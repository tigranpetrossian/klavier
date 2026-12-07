'use client';

import type { ComponentProps } from 'react';
import { classNames } from './class-names';
import { LiftedCanvas } from './canvas/lifted-canvas';
import { useCanvasPart } from './canvas/use-canvas-part';
import './key-bay.css';

const KEY_BAY_PART = { kind: 'key-bay' } as const;
const KEY_BAY_OVERLAY = { kind: 'key-bay' } as const;

function KeyBay({ className, children, ...props }: ComponentProps<'div'>) {
  const { root } = useCanvasPart(KEY_BAY_PART);
  return (
    <div {...props} ref={root} className={classNames('hw-KeyBay', className)}>
      {children}
      <LiftedCanvas part={KEY_BAY_OVERLAY} className="hw-LiftedCanvas hw-KeyBayOverlay" />
    </div>
  );
}

export { KeyBay };
