import { useState, type CSSProperties } from 'react';
import { expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { Backdrop } from './backdrop';
import { KitScene } from './canvas/kit-scene';
import { Knob, type KnobProps } from './knob';

const BENCH_STYLE: CSSProperties = { display: 'grid', placeItems: 'center', height: '100vh' };
const RING_MARGIN = 3;
const CANVAS_READY_TIMEOUT = 10_000;

type Point = { x: number; y: number };

type BenchProps = Omit<KnobProps, 'value' | 'onValueChange' | 'aria-label'> & {
  initial?: number;
  changes: number[];
};

test.each([
  ['up', { x: 0, y: -90 }],
  ['right', { x: 90, y: 0 }],
])('dragging the knob 90px %s from 0 turns it to 0.5', async (_, travel) => {
  const { changes, center } = await renderKnob({});

  await drag(center, moved(center, travel));

  expect(changes).toEqual([0.5]);
});

test('holding Shift drags a fifth as far', async () => {
  const { changes, center } = await renderKnob({});

  await userEvent.keyboard('{Shift>}');
  await drag(center, moved(center, { x: 0, y: -90 }));
  await userEvent.keyboard('{/Shift}');

  expect(changes).toEqual([0.1]);
});

test('dragging snaps the value to the step', async () => {
  const { changes, center } = await renderKnob({ step: 0.25 });

  await drag(center, moved(center, { x: 0, y: -50 }));

  expect(changes).toEqual([0.25]);
});

test('dragging past either end stops at min and max', async () => {
  const { changes, center } = await renderKnob({ min: -1, max: 1 });

  await drag(center, moved(center, { x: 0, y: -400 }));
  await drag(center, moved(center, { x: 0, y: 400 }));

  expect(changes).toEqual([1, -1]);
});

test('ArrowUp on the focused knob adds one step', async () => {
  const { changes, slider } = await renderKnob({ initial: 0.5, step: 0.1 });

  slider.focus();
  await userEvent.keyboard('{ArrowUp}');

  expect(changes).toEqual([0.6]);
});

test('pressing the arc scale jumps to that point, and dragging along it follows the pointer', async () => {
  const { changes, ring } = await renderKnobOnCanvas({ scale: 'arc' });

  await userEvent.pointer({ coords: ring(0), keys: '[MouseLeft>]' });
  expect(changes).toEqual([0.5]);
  await userEvent.pointer([{ coords: ring(90) }, { keys: '[/MouseLeft]' }]);

  expect(changes).toEqual([0.5, 0.83]);
});

test('double-clicking the knob body resets it to the default value', async () => {
  const { changes, center } = await renderKnobOnCanvas({ initial: 0.3, defaultValue: 0.7, scale: 'arc' });

  await doubleClick(center);

  expect(changes).toEqual([0.7]);
});

test('double-clicking the scale does not reset the knob', async () => {
  const { changes, ring } = await renderKnobOnCanvas({ initial: 0.5, defaultValue: 0.7, scale: 'arc' });

  await doubleClick(ring(0));

  expect(changes).toEqual([]);
});

test('a disabled knob ignores drags', async () => {
  const { changes, center, ring } = await renderKnobOnCanvas({ disabled: true, scale: 'arc' });

  await drag(center, moved(center, { x: 0, y: -90 }));
  await drag(ring(0), ring(90));

  expect(changes).toEqual([]);
});

async function renderKnob(props: Omit<BenchProps, 'changes'>) {
  const changes: number[] = [];
  const screen = await render(
    <div style={BENCH_STYLE}>
      <KnobBench {...props} changes={changes} />
    </div>
  );
  return { changes, ...partsOf(screen.getByRole('slider', { name: 'Gain' }).element()) };
}

async function renderKnobOnCanvas(props: Omit<BenchProps, 'changes'>) {
  const changes: number[] = [];
  const screen = await render(
    <KitScene style={BENCH_STYLE}>
      <Backdrop />
      <KnobBench {...props} changes={changes} />
    </KitScene>
  );
  await expect
    .element(page.elementLocator(sceneIn(screen.container)), { timeout: CANVAS_READY_TIMEOUT })
    .toHaveAttribute('data-canvas', 'ready');
  return { changes, ...partsOf(screen.getByRole('slider', { name: 'Gain' }).element()) };
}

function sceneIn(container: HTMLElement): Element {
  const scene = container.querySelector('.hw-KitScene');
  if (scene === null) throw new Error('The kit scene did not render');
  return scene;
}

function partsOf(slider: Element) {
  const body = slider.closest('.hw-Knob');
  if (!(slider instanceof HTMLElement) || body === null) throw new Error('The knob did not render');
  const center = centerOf(body);
  const ringRadius = body.getBoundingClientRect().width / 2 + RING_MARGIN;
  return { slider, center, ring: (degreesFromTop: number) => onCircle(center, ringRadius, degreesFromTop) };
}

function KnobBench({ initial = 0, changes, ...props }: BenchProps) {
  const [value, setValue] = useState(initial);
  const change = (next: number) => {
    changes.push(next);
    setValue(next);
  };
  return <Knob {...props} aria-label="Gain" value={value} onValueChange={change} />;
}

async function drag(from: Point, to: Point): Promise<void> {
  await userEvent.pointer([{ coords: from, keys: '[MouseLeft>]' }, { coords: to }, { keys: '[/MouseLeft]' }]);
}

async function doubleClick(at: Point): Promise<void> {
  await userEvent.pointer({ coords: at, keys: '[MouseLeft][MouseLeft]' });
}

function centerOf(element: Element): Point {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function moved(from: Point, by: Point): Point {
  return { x: from.x + by.x, y: from.y + by.y };
}

function onCircle(center: Point, radius: number, degreesFromTop: number): Point {
  const radians = (degreesFromTop * Math.PI) / 180;
  return moved(center, { x: radius * Math.sin(radians), y: -radius * Math.cos(radians) });
}
