import { describe, expect, it } from 'vitest';
import { SECTIONS, type FieldInput, type FieldSpec, type RowSpec } from './tunable-sections';
import { LIGHT_RIG } from '@/components/hardware/canvas/light-rig';
import { sliderTravel, type SliderTravel } from '@/lib/tuner/ui/slider-curve';

const LIGHTING_SECTIONS = ['Tone', 'Lighting'];
const VALUE_TYPES: Record<FieldInput['kind'], string> = {
  number: 'number',
  angle: 'number',
  color: 'string',
  switch: 'boolean',
};
const EDGE_SHARE = 0.1;
const MAX_PRESSES = 10_000;

type NumberInput = Extract<FieldInput, { kind: 'number' }>;

describe('SECTIONS', () => {
  it('points every lighting row at a value of the right kind in the light rig', () => {
    for (const spec of lightingFields()) {
      const value = valueAt(LIGHT_RIG, spec.path);
      expect([spec.path.join('.'), typeof value]).toEqual([spec.path.join('.'), VALUE_TYPES[spec.input.kind]]);
    }
  });

  it('keeps every lighting default inside its slider and away from both ends', () => {
    for (const spec of lightingFields()) {
      if (spec.input.kind !== 'number') continue;
      const value = valueAt(LIGHT_RIG, spec.path);
      if (typeof value !== 'number') throw new Error(`${spec.path.join('.')} is not a number`);
      const share = trackShare(value, travelOf(spec.input));
      expect([spec.path.join('.'), share >= EDGE_SHARE && share <= 1 - EDGE_SHARE]).toEqual([
        spec.path.join('.'),
        true,
      ]);
    }
  });

  it('walks every lighting slider from end to end with arrow keys, moving on every press', () => {
    for (const spec of lightingFields()) {
      if (spec.input.kind !== 'number') continue;
      const { min, max } = spec.input;
      const travel = travelOf(spec.input);
      expect([spec.path.join('.'), walk(travel, min, max, 1)]).toEqual([spec.path.join('.'), max]);
      expect([spec.path.join('.'), walk(travel, max, min, -1)]).toEqual([spec.path.join('.'), min]);
    }
  });
});

function lightingFields(): FieldSpec[] {
  return SECTIONS.filter((section) => LIGHTING_SECTIONS.includes(section.title))
    .flatMap((section): readonly RowSpec[] =>
      'tabs' in section ? section.tabs.flatMap((tab) => tab.rows) : section.rows
    )
    .filter((row): row is FieldSpec => row.kind === 'field');
}

function travelOf(input: NumberInput): SliderTravel {
  return sliderTravel(input.curve ?? 'linear', input.min, input.max, input.step);
}

function trackShare(value: number, travel: SliderTravel): number {
  return (travel.toPosition(value) - travel.min) / (travel.max - travel.min);
}

function walk(travel: SliderTravel, from: number, to: number, direction: number): number {
  let value = from;
  for (let press = 0; press < MAX_PRESSES && value !== to; press++) {
    const next = travel.nudge(value, direction);
    if (next === value) return value;
    value = next;
  }
  return value;
}

function valueAt(record: unknown, path: readonly string[]): unknown {
  let current = record;
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = Reflect.get(current, key);
  }
  return current;
}
