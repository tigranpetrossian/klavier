'use client';

import type { ComponentProps } from 'react';
import { classNames } from './class-names';
import { useCanvasPart } from './canvas/use-canvas-part';
import './surface.css';

const SURFACE_PART = { kind: 'surface' } as const;

function Surface({ className, ...props }: ComponentProps<'div'>) {
  const { root } = useCanvasPart(SURFACE_PART);
  return <div {...props} ref={root} className={classNames('hw-Surface', className)} />;
}

export { Surface };
