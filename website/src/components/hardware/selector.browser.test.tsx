import { useState } from 'react';
import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { Selector, type SelectorOption } from './selector';

type Waveform = 'sine' | 'square' | 'saw';

const WAVEFORMS: readonly SelectorOption<Waveform>[] = [
  { value: 'sine', label: 'Sine' },
  { value: 'square', label: 'Square' },
  { value: 'saw', label: 'Saw' },
];

test('Next on the last option selects the first', async () => {
  const changes: Waveform[] = [];
  const screen = await render(<SelectorBench initial="saw" changes={changes} />);

  await screen.getByRole('button', { name: 'Next' }).click();

  expect(changes).toEqual(['sine']);
});

test('Previous on the first option selects the last', async () => {
  const changes: Waveform[] = [];
  const screen = await render(<SelectorBench initial="sine" changes={changes} />);

  await screen.getByRole('button', { name: 'Previous' }).click();

  expect(changes).toEqual(['saw']);
});

test('choosing an option from the display selects it', async () => {
  const changes: Waveform[] = [];
  const screen = await render(<SelectorBench initial="sine" changes={changes} />);

  await screen.getByRole('combobox', { name: 'Waveform' }).click();
  await screen.getByRole('option', { name: 'Square' }).click();

  expect(changes).toEqual(['square']);
  await expect.element(screen.getByRole('combobox', { name: 'Waveform' })).toHaveTextContent('Square');
});

function SelectorBench({ initial, changes }: { initial: Waveform; changes: Waveform[] }) {
  const [value, setValue] = useState(initial);
  const change = (next: Waveform) => {
    changes.push(next);
    setValue(next);
  };
  return <Selector aria-label="Waveform" options={WAVEFORMS} value={value} onValueChange={change} />;
}
