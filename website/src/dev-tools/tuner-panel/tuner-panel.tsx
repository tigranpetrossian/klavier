'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { SearchField, SearchResults, SearchToggle } from './panel-search';
import type { TargetSpec } from './panel-spec';
import { TargetMenu, TargetPicker, useSelectedTarget } from './target-select';
import { TunableSections } from './tunable-sections';
import { remeasureCanvases } from '@/components/hardware/canvas/canvas-registry';
import { useTunables } from '@/lib/tuner/react';
import { Panel, Section } from '@/lib/tuner/ui';

const PAGES: CSSProperties = { gap: 0 };
const PAGE_BAR: CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 1,
  alignItems: 'center',
  height: 'var(--space-10)',
  backgroundColor: 'var(--figma-color-bg)',
  borderBottom: '1px solid var(--figma-color-border)',
};

export function TunerPanel() {
  const [target, selectTarget] = useSelectedTarget();
  const [query, setQuery] = useState<string | null>(null);
  const showTarget = (id: string) => {
    setQuery(null);
    selectTarget(id);
  };
  return (
    <Panel.Root>
      <Panel.Trigger />
      <Panel.Drawer>
        <Panel.Header>
          {query === null ? (
            <TargetMenu target={target} onSelect={showTarget} />
          ) : (
            <SearchField query={query} onQueryChange={setQuery} onClose={() => setQuery(null)} />
          )}
          <TargetPicker onPick={showTarget} />
          <SearchToggle open={query !== null} onOpenChange={(open) => setQuery(open ? '' : null)} />
          <Panel.Undo />
          <Panel.Redo />
          <Panel.Close />
        </Panel.Header>
        <Panel.Body>
          <CanvasMeasurements />
          {query === null ? <TargetSettings key={target.id} target={target} /> : <SearchResults query={query} />}
        </Panel.Body>
        <Panel.Footer>
          <Panel.Reset />
          <Panel.Save />
        </Panel.Footer>
      </Panel.Drawer>
    </Panel.Root>
  );
}

function CanvasMeasurements() {
  const tunables = useTunables();
  useEffect(() => remeasureCanvases(), [tunables]);
  return null;
}

function TargetSettings({ target }: { target: TargetSpec }) {
  if ('sections' in target) return <TunableSections sections={target.sections} />;
  return (
    <Section.Tabs defaultValue={target.pages[0]?.title} style={PAGES}>
      <Section.TabList style={PAGE_BAR}>
        {target.pages.map((page) => (
          <Section.Tab key={page.title} value={page.title}>
            {page.title}
          </Section.Tab>
        ))}
      </Section.TabList>
      {target.pages.map((page) => (
        <Section.TabPanel key={page.title} value={page.title} style={PAGES}>
          <TunableSections sections={page.sections} />
        </Section.TabPanel>
      ))}
    </Section.Tabs>
  );
}
