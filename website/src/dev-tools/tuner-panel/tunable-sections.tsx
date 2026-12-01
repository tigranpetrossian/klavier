import type { CSSProperties } from 'react';
import type { RowSpec, SectionSpec, TabSpec } from './panel-spec';
import { rowKey, TunableRow } from './tunable-rows';
import { Section } from '@/lib/tuner/ui';

const UNTITLED_BODY: CSSProperties = { paddingBlockStart: 'var(--space-3)' };

export function TunableSections({ sections }: { sections: readonly SectionSpec[] }) {
  return sections.map((section, index) => <TunableSection key={section.title ?? index} section={section} />);
}

export function TunableSection({ section }: { section: SectionSpec }) {
  const { title } = section;
  return (
    <Section.Root>
      {title !== undefined && (
        <Section.Header>
          <Section.Title>{title}</Section.Title>
        </Section.Header>
      )}
      <Section.Body style={title === undefined ? UNTITLED_BODY : undefined}>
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
  return rows.map((row) => <TunableRow key={rowKey(row)} row={row} />);
}
