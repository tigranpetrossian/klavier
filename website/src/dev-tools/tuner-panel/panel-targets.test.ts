import { describe, expect, it } from 'vitest';
import { motionCodec } from './motion-codec';
import {
  grainRows,
  type ColorSource,
  type FieldSource,
  type NumberCell,
  type NumberFormat,
  type NumberSource,
  type RowSpec,
  type SectionSpec,
} from './panel-spec';
import { TARGETS } from './panel-targets';
import { isRecord, valueAt } from './record-fields';
import path from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { LIGHT_RIG } from '@/components/hardware/canvas/light-rig';
import {
  BACKDROP_MATERIAL,
  KEY_BAY_MATERIAL,
  KEY_MATERIAL,
  KNOB_MATERIAL,
  LAMP_MATERIAL,
  METER_MATERIAL,
  RECESS_MATERIAL,
  RULE_MATERIAL,
  SCREEN_MATERIAL,
  SLIDER_MATERIAL,
  SURFACE_MATERIAL,
} from '@/components/hardware/canvas/materials';
import { sliderTravel, type SliderTravel } from '@/lib/tuner/ui/slider-curve';

const TUNABLE_RECORDS: Readonly<Record<string, unknown>> = {
  'light.rig': LIGHT_RIG,
  'kit.backdrop': BACKDROP_MATERIAL,
  'kit.surface': SURFACE_MATERIAL,
  'kit.recess': RECESS_MATERIAL,
  'kit.rule': RULE_MATERIAL,
  'kit.keyBay': KEY_BAY_MATERIAL,
  'kit.key': KEY_MATERIAL,
  'kit.knob': KNOB_MATERIAL,
  'kit.slider': SLIDER_MATERIAL,
  'kit.screen': SCREEN_MATERIAL,
  'kit.meter': METER_MATERIAL,
  'kit.lamp': LAMP_MATERIAL,
};
const SCENE_ID = 'scene';
const LIGHTING = 'Lighting';
const COMPONENTS_ROOT = path.resolve(import.meta.dirname, '../../components');
const STYLESHEET_FILE = /\.css$/;
const COMPONENT_FILE = /(?<!\.test)\.tsx$/;
const CLASS_SELECTOR = /^\.([\w-]+)$/;
const EDGE_SHARE = 0.1;
const MAX_PRESSES = 10_000;

type NamedValue = { name: string; value: unknown };

type NumberSlot = { name: string; value: number; format: NumberFormat };

describe('TARGETS', () => {
  it('gives every target its own id', () => {
    const ids = TARGETS.map((target) => target.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('picks every target by class names the site renders', () => {
    const source = siteSources();
    for (const target of TARGETS) {
      for (const className of classNamesIn(target.selector)) {
        expect([target.id, className, source.includes(className)]).toEqual([target.id, className, true]);
      }
    }
  });

  it('points every row at a value of the kind it edits', () => {
    for (const { name, value, kind } of fieldValues()) expect([name, kindOf(value)]).toEqual([name, kind]);
  });

  it('reads every motion as a tween the animation field can edit', () => {
    for (const source of motionSources()) {
      const record = TUNABLE_RECORDS[source.id];
      expect([sourceName(source), motionCodec(source.path).check(record)]).toEqual([sourceName(source), true]);
    }
  });

  it('keeps every default inside the range of its field', () => {
    for (const { name, value, format } of numberSlots()) {
      expect([name, value >= format.min && value <= format.max]).toEqual([name, true]);
    }
  });

  it('keeps every lighting default away from both ends of its slider', () => {
    for (const { name, value, format } of lightingSlots()) {
      const share = trackShare(value, travelOf(format));
      expect([name, share >= EDGE_SHARE && share <= 1 - EDGE_SHARE]).toEqual([name, true]);
    }
  });

  it('walks every lighting slider from end to end with arrow keys, moving on every press', () => {
    for (const { name, format } of lightingSlots()) {
      const travel = travelOf(format);
      expect([name, walk(travel, format.min, format.max, 1)]).toEqual([name, format.max]);
      expect([name, walk(travel, format.max, format.min, -1)]).toEqual([name, format.min]);
    }
  });

  it('names only custom properties the site declares', () => {
    const css = siteStylesheets();
    for (const name of propertyNames()) expect([name, css.includes(`${name}:`)]).toEqual([name, true]);
  });
});

function allRows(): RowSpec[] {
  return TARGETS.flatMap((target) =>
    'pages' in target ? target.pages.flatMap((page) => page.sections) : target.sections
  )
    .flatMap(sectionRows)
    .flatMap((row) => (row.kind === 'grain' ? [row, ...grainRows(row.source)] : [row]));
}

function sectionRows(section: SectionSpec): readonly RowSpec[] {
  return 'tabs' in section ? section.tabs.flatMap((tab) => tab.rows) : section.rows;
}

function numberCells(rows: readonly RowSpec[] = allRows()): NumberCell[] {
  return rows.flatMap((row): readonly NumberCell[] => {
    if (row.kind === 'slider') return [row];
    if (row.kind === 'pair') return row.cells;
    return [];
  });
}

function fieldValues(): (NamedValue & { kind: string })[] {
  return allRows().flatMap((row) => {
    if (row.kind === 'slider') return fieldValue(row.source, 'number');
    if (row.kind === 'pair') return row.cells.flatMap((cell) => fieldValue(cell.source, 'number'));
    if (row.kind === 'color') return fieldValue(row.source, 'string');
    if (row.kind === 'switch') return fieldValue(row.source, 'boolean');
    if (row.kind === 'grain') return fieldValue(row.source, 'record');
    if (row.kind === 'motion') return fieldValue(row.source, 'record');
    if (row.kind === 'light') {
      return [
        ...fieldValue({ kind: 'field', id: row.id, path: row.angle }, 'number'),
        ...fieldValue({ kind: 'field', id: row.id, path: row.intensity }, 'number'),
      ];
    }
    return [];
  });
}

function fieldValue(source: NumberSource | ColorSource, kind: string): (NamedValue & { kind: string })[] {
  if (source.kind !== 'field') return [];
  return [{ name: sourceName(source), value: valueAt(TUNABLE_RECORDS[source.id], source.path), kind }];
}

function numberSlots(): NumberSlot[] {
  const cells = numberCells().flatMap((cell): NumberSlot[] => {
    const { source, format } = cell;
    if (source.kind === 'constant') return [{ name: source.id, value: source.fallback, format }];
    if (source.kind === 'property') return [];
    const value = valueAt(TUNABLE_RECORDS[source.id], source.path);
    return typeof value === 'number' ? [{ name: sourceName(source), value, format }] : [];
  });
  const intensities = allRows().flatMap((row): NumberSlot[] => {
    if (row.kind !== 'light') return [];
    const value = valueAt(TUNABLE_RECORDS[row.id], row.intensity);
    return typeof value === 'number' ? [{ name: row.intensity.join('.'), value, format: row.format }] : [];
  });
  return [...cells, ...intensities];
}

function lightingSlots(): NumberSlot[] {
  const lightingNames = new Set(
    numberCells(lightingRows()).flatMap((cell) => (cell.source.kind === 'field' ? [sourceName(cell.source)] : []))
  );
  return numberSlots().filter((slot) => lightingNames.has(slot.name));
}

function lightingRows(): RowSpec[] {
  const scene = TARGETS.find((target) => target.id === SCENE_ID);
  const page =
    scene !== undefined && 'pages' in scene ? scene.pages.find((each) => each.title === LIGHTING) : undefined;
  return (page?.sections ?? []).flatMap(sectionRows);
}

function motionSources(): FieldSource[] {
  return allRows().flatMap((row) => (row.kind === 'motion' ? [row.source] : []));
}

function propertyNames(): string[] {
  const sources = allRows().flatMap((row) => {
    if (row.kind === 'pair') return row.cells.map((cell) => cell.source);
    if (row.kind === 'slider' || row.kind === 'color') return [row.source];
    return [];
  });
  return sources.flatMap((source) => (source.kind === 'property' ? [source.name] : []));
}

function siteStylesheets(): string {
  return siteFiles(STYLESHEET_FILE);
}

function siteSources(): string {
  return siteFiles(COMPONENT_FILE);
}

function siteFiles(pattern: RegExp): string {
  return readdirSync(COMPONENTS_ROOT, { recursive: true, encoding: 'utf8' })
    .filter((file) => pattern.test(file))
    .map((file) => readFileSync(path.join(COMPONENTS_ROOT, file), 'utf8'))
    .join('\n');
}

function kindOf(value: unknown): string {
  return isRecord(value) ? 'record' : typeof value;
}

function sourceName(source: FieldSource): string {
  return `${source.id}:${source.path.join('.')}`;
}

function classNamesIn(selector: string): string[] {
  return selector.split(',').map((part) => part.trim().replace(CLASS_SELECTOR, '$1'));
}

function travelOf(format: NumberFormat): SliderTravel {
  return sliderTravel(format.curve ?? 'linear', format.min, format.max, format.step);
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
