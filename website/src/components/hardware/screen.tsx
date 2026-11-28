'use client';

import type { ReactNode } from 'react';
import { classNames } from './class-names';
import { LiftedCanvas } from './canvas/lifted-canvas';
import { useCanvasPart } from './canvas/use-canvas-part';
import './surface.css';
import './legend.css';
import './screen.css';

const SCREEN_PART = { kind: 'screen', window: 'glass' } as const;
const GLASS_PART = { kind: 'glass' } as const;
const GLASS_OVERLAY = { kind: 'glass', grid: true } as const;

type ScreenProps = { children?: ReactNode; className?: string };

function Screen({ children, className }: ScreenProps) {
  const { root } = useCanvasPart(SCREEN_PART);
  const { root: glassRef } = useCanvasPart(GLASS_PART);
  return (
    <div ref={root} className={classNames('hw-Screen', className)}>
      <div ref={glassRef} className="hw-ScreenGlass">
        <div className="hw-ScreenContent hw-LegendType">{children}</div>
        <LiftedCanvas part={GLASS_OVERLAY} className="hw-LiftedCanvas hw-ScreenOverlay" />
      </div>
    </div>
  );
}

export { Screen };
