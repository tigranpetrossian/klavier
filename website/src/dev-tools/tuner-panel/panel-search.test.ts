import { describe, expect, it } from 'vitest';
import { searchTargets } from './panel-search';
import type { RowSpec } from './panel-spec';
import { TARGETS } from './panel-targets';

describe('searchTargets', () => {
  it('finds nothing for a blank query', () => {
    expect(searchTargets(TARGETS, '   ')).toEqual([]);
  });

  it('matches every word against the target, tab, section and row names together', () => {
    const groups = searchTargets(TARGETS, 'knob SHADOW reach');

    expect(groups.map((group) => [group.title, group.rows.map(rowLabel)])).toEqual([
      ['Knob › Knob › Shadow', ['Reach']],
    ]);
  });

  it('keeps every row of a section whose name matches', () => {
    const groups = searchTargets(TARGETS, 'rule');

    expect(groups.map((group) => [group.title, group.rows.map(rowLabel)])).toEqual([
      ['Rule › Recess multipliers', ['Depth', 'Highlight', 'Shadow', 'Softness']],
    ]);
  });

  it('names the tab of a section with tabs', () => {
    const titles = searchTargets(TARGETS, 'fill falloff').map((group) => group.title);

    expect(titles).toEqual(['Scene › Lighting › Lights › Fill']);
  });

  it('matches either name of a pair of fields', () => {
    const groups = searchTargets(TARGETS, 'item height');

    expect(groups.map((group) => [group.title, group.rows.map(rowLabel)])).toEqual([
      ['Selector › Menu', ['Radius + Item height']],
    ]);
  });

  it('finds nothing when a word matches no setting', () => {
    expect(searchTargets(TARGETS, 'knob zebra')).toEqual([]);
  });
});

function rowLabel(row: RowSpec): string {
  return row.kind === 'pair' ? row.cells.map((cell) => cell.label).join(' + ') : row.label;
}
