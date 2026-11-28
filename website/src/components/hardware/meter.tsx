'use client';

import { Meter as BaseMeter } from '@base-ui/react/meter';
import type { ReactNode } from 'react';
import { classNames } from './class-names';
import { LiftedCanvas } from './canvas/lifted-canvas';
import { useCanvasPart } from './canvas/use-canvas-part';
import { clamp } from './number-range';
import { tunable } from '@/lib/tuner/tunable';
import './surface.css';
import './screen.css';
import './meter.css';

const METER_SEGMENTS = tunable('meter.segments', 16);
const METER_PEAK_SEGMENTS = tunable('meter.peakSegments', 3);
const METER_WINDOW_PART = { kind: 'screen', window: 'meter' } as const;
const GLASS_PART = { kind: 'glass' } as const;
const GLASS_OVERLAY = { kind: 'glass', grid: false } as const;

type MeterProps = {
  levels: readonly number[];
  'aria-label': string;
  segments?: number;
  peakSegments?: number;
  className?: string;
};

function Meter(props: MeterProps) {
  const { levels, segments = METER_SEGMENTS, peakSegments = METER_PEAK_SEGMENTS } = props;
  const { root } = useCanvasPart(METER_WINDOW_PART);
  return (
    <BaseMeter.Root
      className={classNames('hw-Meter', props.className)}
      aria-label={props['aria-label']}
      min={0}
      max={1}
      value={loudest(levels)}
    >
      <BaseMeter.Track ref={root} className="hw-Screen hw-MeterWindow">
        <MeterGlass>
          <span className="hw-MeterColumns">
            {levels.map((level, channel) => (
              <span key={channel} className="hw-MeterColumn">
                {segmentStates(level, segments, peakSegments).map((segment, index) => (
                  <MeterSegment key={index} lit={segment.lit} zone={segment.peak ? 'peak' : 'signal'} />
                ))}
              </span>
            ))}
          </span>
        </MeterGlass>
      </BaseMeter.Track>
    </BaseMeter.Root>
  );
}

function MeterGlass({ children }: { children: ReactNode }) {
  const { root } = useCanvasPart(GLASS_PART);
  return (
    <span ref={root} className="hw-ScreenGlass">
      {children}
      <LiftedCanvas part={GLASS_OVERLAY} className="hw-LiftedCanvas hw-ScreenOverlay" />
    </span>
  );
}

function MeterSegment({ lit, zone }: { lit: boolean; zone: 'signal' | 'peak' }) {
  const { root } = useCanvasPart({ kind: 'meter-segment', zone, lit });
  return <span ref={root} className="hw-MeterSegment" data-lit={lit ? '' : undefined} data-zone={zone} />;
}

type SegmentState = { lit: boolean; peak: boolean };

function segmentStates(level: number, segments: number, peakSegments: number): readonly SegmentState[] {
  const count = Math.max(1, Math.round(segments));
  const litCount = Math.round(clamp(level, 0, 1) * count);
  return Array.from({ length: count }, (_, index) => ({
    lit: index < litCount,
    peak: index >= count - peakSegments,
  }));
}

function loudest(levels: readonly number[]): number {
  return clamp(Math.max(0, ...levels), 0, 1);
}

export { Meter };
export type { MeterProps };
