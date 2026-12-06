'use client';

import { useCanvasPart } from './canvas/use-canvas-part';
import './backdrop.css';

const BACKDROP_PART = { kind: 'backdrop' } as const;

function Backdrop() {
  const { root } = useCanvasPart(BACKDROP_PART);
  return <div ref={root} className="hw-Backdrop" aria-hidden />;
}

export { Backdrop };
