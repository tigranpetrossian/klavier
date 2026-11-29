'use client';

import { useEffect } from 'react';
import { TunableRow } from './tunable-rows';
import { SECTIONS, type RowSpec, type SectionSpec, type TabSpec } from './tunable-sections';
import { remeasureCanvases } from '@/components/hardware/canvas/canvas-registry';
import { useTunables } from '@/lib/tuner/react';
import { Panel, Section } from '@/lib/tuner/ui';

export function TunerPanel() {
  return (
    <Panel.Root>
      <Panel.Trigger />
      <Panel.Drawer>
        <Panel.Header>
          <Panel.Title>Tuner</Panel.Title>
          <Panel.Undo />
          <Panel.Redo />
          <Panel.Close />
        </Panel.Header>
        <Panel.Body>
          <CanvasMeasurements />
          {SECTIONS.map((section, index) => (
            <TunableSection key={index} section={section} />
          ))}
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

function TunableSection({ section }: { section: SectionSpec }) {
  return (
    <Section.Root collapsible defaultOpen={section.open}>
      <Section.Header>
        <Section.Trigger>
          <Section.Title>{section.title}</Section.Title>
        </Section.Trigger>
      </Section.Header>
      <Section.Body>
        {'tabs' in section ? <TunableTabs tabs={section.tabs} /> : <TunableRows rows={section.rows} />}
      </Section.Body>
    </Section.Root>
  );
}

function TunableTabs({ tabs }: { tabs: readonly TabSpec[] }) {
  return (
    <Section.Tabs defaultValue={tabs[0]?.title}>
      <Section.TabList>
        {tabs.map((tab) => (
          <Section.Tab key={tab.title} value={tab.title}>
            {tab.title}
          </Section.Tab>
        ))}
      </Section.TabList>
      {tabs.map((tab) => (
        <Section.TabPanel key={tab.title} value={tab.title}>
          <TunableRows rows={tab.rows} />
        </Section.TabPanel>
      ))}
    </Section.Tabs>
  );
}

function TunableRows({ rows }: { rows: readonly RowSpec[] }) {
  return rows.map((row) => <TunableRow key={rowKey(row)} spec={row} />);
}

function rowKey(row: RowSpec): string {
  if (row.kind === 'constant') return row.id;
  if (row.kind === 'field') return `${row.id}:${row.path.join('.')}`;
  return row.name;
}
