import { describe, expect, it } from 'vitest';
import { SLIDER_MATERIAL } from '../materials';
import type { Shape } from '../paint-ops';
import { paintTick } from './slider-painter';

const MARK: Shape = { x: 10, y: 20, width: 6, height: 1, radii: [0.5, 0.5, 0.5, 0.5], rotation: 0 };

describe('paintTick', () => {
  it('prints both marks in ink at the tick opacity, dimmer for minor ticks', () => {
    const ink = [0.9, 0.9, 0.9] as const;
    const [major] = paintTick([MARK, { ...MARK, x: 40 }], 'major', ink, SLIDER_MATERIAL);
    const [minor] = paintTick([MARK], 'minor', ink, SLIDER_MATERIAL);
    const alpha = (op: typeof major) =>
      op?.kind === 'body' && op.layers[0]?.kind === 'fill' && op.layers[0].paint.kind === 'solid'
        ? op.layers[0].paint.color[3]
        : null;
    expect(major?.kind === 'body' && major.layers).toHaveLength(2);
    expect(alpha(major)).toBeCloseTo(SLIDER_MATERIAL.tickOpacity);
    expect(alpha(minor)).toBeCloseTo(SLIDER_MATERIAL.tickOpacity * 0.6);
  });
});
