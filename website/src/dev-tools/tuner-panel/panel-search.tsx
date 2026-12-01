import type { CSSProperties, KeyboardEvent } from 'react';
import { HeaderToggle } from './header-toggle';
import type { PageSpec, RowSpec, SectionSpec, TargetSpec } from './panel-spec';
import { TARGETS } from './panel-targets';
import { TunableSection } from './tunable-sections';
import { Input, SearchIcon, Text } from '@/lib/tuner/ui';

export type SearchGroup = { key: string; title: string; rows: readonly RowSpec[] };

type RowGroup = { path: readonly string[]; rows: readonly RowSpec[] };

type SearchFieldProps = { query: string; onQueryChange(query: string): void; onClose(): void };

const SEARCH_LABEL = 'Search';
const WORD_BREAK = /\s+/;
const PATH_SEPARATOR = ' › ';
const FIELD: CSSProperties = { flex: 1, minWidth: 0, marginInlineEnd: 'var(--space-2)' };
const MESSAGE: CSSProperties = { padding: 'var(--space-4)' };

export function SearchField({ query, onQueryChange, onClose }: SearchFieldProps) {
  const closeOnEscape = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return (
    <Input
      aria-label={SEARCH_LABEL}
      placeholder={SEARCH_LABEL}
      style={FIELD}
      value={query}
      autoFocus
      onChange={(event) => onQueryChange(event.target.value)}
      onKeyDown={closeOnEscape}
    />
  );
}

export function SearchToggle({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <HeaderToggle label={SEARCH_LABEL} pressed={open} onClick={() => onOpenChange(!open)}>
      <SearchIcon size="6" />
    </HeaderToggle>
  );
}

export function SearchResults({ query }: { query: string }) {
  if (query.trim() === '') return <SearchMessage>Type to search every setting.</SearchMessage>;
  const groups = searchTargets(TARGETS, query);
  if (groups.length === 0) return <SearchMessage>No settings match “{query.trim()}”.</SearchMessage>;
  return groups.map((group) => <TunableSection key={group.key} section={{ title: group.title, rows: group.rows }} />);
}

export function searchTargets(targets: readonly TargetSpec[], query: string): SearchGroup[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  return targets.flatMap(rowGroupsOf).flatMap((group) => {
    const rows = group.rows.filter((row) => matchesEvery(words, [...group.path, ...rowLabels(row)]));
    if (rows.length === 0) return [];
    return [{ key: group.path.join('/'), title: group.path.join(PATH_SEPARATOR), rows }];
  });
}

function SearchMessage({ children }: { children: string | string[] }) {
  return (
    <Text block color="secondary" style={MESSAGE}>
      {children}
    </Text>
  );
}

function rowGroupsOf(target: TargetSpec): RowGroup[] {
  return pagesOf(target).flatMap((page) =>
    page.sections.flatMap((section) => sectionGroups(section, [target.label, page.title, section.title]))
  );
}

function pagesOf(target: TargetSpec): readonly (Omit<PageSpec, 'title'> & { title?: string })[] {
  return 'pages' in target ? target.pages : [{ sections: target.sections }];
}

function sectionGroups(section: SectionSpec, parts: readonly (string | undefined)[]): RowGroup[] {
  const path = parts.filter((part) => part !== undefined);
  if ('rows' in section) return [{ path, rows: section.rows }];
  return section.tabs.map((tab) => ({ path: [...path, tab.title], rows: tab.rows }));
}

function rowLabels(row: RowSpec): readonly string[] {
  return row.kind === 'pair' ? row.cells.map((cell) => cell.label) : [row.label];
}

function matchesEvery(words: readonly string[], texts: readonly string[]): boolean {
  const haystack = texts.join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word));
}

function queryWords(query: string): string[] {
  return query.toLowerCase().split(WORD_BREAK).filter(Boolean);
}
