import type { SliderCurve } from '@/lib/tuner/ui';

export type Unit = '' | 'px' | 'em';

export type NumberFormat = {
  min: number;
  max: number;
  step: number;
  suffix?: string;
  allowedUnits?: string[];
  scale?: number;
  precision?: number;
  curve?: SliderCurve;
};

export type FieldSource = { kind: 'field'; id: string; path: readonly string[] };

export type NumberPropertySource = { kind: 'property'; name: string; unit: Unit };

export type ColorPropertySource = { kind: 'property'; name: string };

export type ConstantSource = { kind: 'constant'; id: string; fallback: number };

export type NumberSource = NumberPropertySource | FieldSource | ConstantSource;

export type ColorSource = ColorPropertySource | FieldSource;

export type NumberCell = { label: string; source: NumberSource; format: NumberFormat };

export type SliderRowSpec = { kind: 'slider' } & NumberCell;

export type PairRowSpec = { kind: 'pair'; cells: readonly [NumberCell, NumberCell] };

export type ColorRowSpec = { kind: 'color'; label: string; source: ColorSource };

export type SwitchRowSpec = { kind: 'switch'; label: string; source: FieldSource };

export type LightRowSpec = {
  kind: 'light';
  label: string;
  id: string;
  angle: readonly string[];
  intensity: readonly string[];
  format: NumberFormat;
};

export type GrainRowSpec = { kind: 'grain'; label: string; source: FieldSource };

export type MotionRowSpec = { kind: 'motion'; label: string; source: FieldSource };

export type RowSpec =
  SliderRowSpec | PairRowSpec | ColorRowSpec | SwitchRowSpec | LightRowSpec | GrainRowSpec | MotionRowSpec;

export type TabSpec = { title: string; rows: readonly RowSpec[] };

export type SectionSpec = { title?: string } & ({ rows: readonly RowSpec[] } | { tabs: readonly TabSpec[] });

export type PageSpec = { title: string; sections: readonly SectionSpec[] };

export type TargetSpec = { id: string; label: string; selector: string } & (
  { sections: readonly SectionSpec[] } | { pages: readonly PageSpec[] }
);

const FINE_STEP = 0.01;
const PERCENT = 100;
const TIMES = { suffix: '×', allowedUnits: ['x'] };
const GRAIN_SIZE: NumberFormat = { min: 128, max: 1024, step: 8 };
const GRAIN_OFFSET: NumberFormat = { min: 0, max: 1024, step: 1 };

export function field(id: string, path: string): FieldSource {
  return { kind: 'field', id, path: path.split('.') };
}

export function property(name: string, unit: Unit = ''): NumberPropertySource {
  return { kind: 'property', name, unit };
}

export function colorProperty(name: string): ColorPropertySource {
  return { kind: 'property', name };
}

export function constant(id: string, fallback: number): ConstantSource {
  return { kind: 'constant', id, fallback };
}

export function cell(label: string, source: NumberSource, format: NumberFormat): NumberCell {
  return { label, source, format };
}

export function slider(label: string, source: NumberSource, format: NumberFormat): SliderRowSpec {
  return { kind: 'slider', label, source, format };
}

export function pxSlider(label: string, name: string, min: number, max: number, step = 1): SliderRowSpec {
  return slider(label, property(name, 'px'), px(min, max, step));
}

export function pxCell(label: string, name: string, min: number, max: number, step = 1): NumberCell {
  return cell(label, property(name, 'px'), px(min, max, step));
}

export function pair(first: NumberCell, second: NumberCell): PairRowSpec {
  return { kind: 'pair', cells: [first, second] };
}

export function color(label: string, source: ColorSource): ColorRowSpec {
  return { kind: 'color', label, source };
}

export function toggle(label: string, source: FieldSource): SwitchRowSpec {
  return { kind: 'switch', label, source };
}

export function grain(id: string, path = 'grain'): GrainRowSpec {
  return { kind: 'grain', label: 'Grain', source: field(id, path) };
}

export function motion(label: string, id: string, path: string): MotionRowSpec {
  return { kind: 'motion', label, source: field(id, path) };
}

export function lightDirection(id: string, light: string, format: NumberFormat): LightRowSpec {
  return { kind: 'light', label: 'Direction', id, angle: [light, 'angle'], intensity: [light, 'intensity'], format };
}

export function grainRows({ id, path }: FieldSource): readonly RowSpec[] {
  const at = (key: string): FieldSource => ({ kind: 'field', id, path: [...path, ...key.split('.')] });
  return [
    slider('Amount', at('amount'), fine(1)),
    slider('Size', at('size'), GRAIN_SIZE),
    slider('Mean', at('mean'), { min: 0, max: 1, step: 0.001 }),
    slider('Contrast', at('contrast'), { min: 0, max: 0.1, step: 0.0005 }),
    slider('Softness', at('softness'), fine(2)),
    slider('Stretch', at('stretch'), fine(4, 0.25)),
    slider('Seed', at('seed'), { min: 1, max: 100, step: 1 }),
    slider('Speckle', at('speckle.amount'), fine(1)),
    slider('Threshold', at('speckle.threshold'), { min: 0, max: 1, step: 0.001 }),
    slider('Speckle scale', at('speckle.scale'), fine(4, 0.5)),
    pair(
      cell('Offset X', at('speckle.offset.0'), GRAIN_OFFSET),
      cell('Offset Y', at('speckle.offset.1'), GRAIN_OFFSET)
    ),
  ];
}

export function fine(max: number, min = 0): NumberFormat {
  return { min, max, step: FINE_STEP };
}

export function times(max: number, min = 0): NumberFormat {
  return { ...fine(max, min), ...TIMES };
}

export function percent(max: number): NumberFormat {
  return { min: 0, max, step: FINE_STEP, scale: PERCENT, precision: 0, suffix: '%' };
}

export function shareOfMax(range: NumberFormat, precision: number): NumberFormat {
  return { ...range, scale: PERCENT / range.max, precision, suffix: '%' };
}

export function px(min: number, max: number, step = 1): NumberFormat {
  return { min, max, step, suffix: 'px' };
}
