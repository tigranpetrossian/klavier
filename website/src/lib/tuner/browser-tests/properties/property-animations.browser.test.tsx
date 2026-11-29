import { beforeEach, expect, onTestFinished, test } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import { renderSession } from '../support/harness';
import { clearPropertyTuning, serveStylesheet } from '../support/property-harness';
import animations from './property-animations/animations.css?raw';
import { usePropertyAnimations } from '@/lib/tuner/react';
import type { Animation } from '@/lib/tuner/animation';

const SPRING: Animation = { type: 'spring', stiffness: 300, damping: 18, mass: 2.4, delay: 50 };

beforeEach(clearPropertyTuning);

test('a duration and a timing function declared in one rule are an animation, with an optional delay', async () => {
  serveStylesheet(animations);
  await renderSession();
  const found = await renderAnimations();

  await expect
    .poll(() => found.result.current.map(({ name, context, delay }) => ({ name, context, delay })))
    .toEqual([
      { name: '--toast', context: '.toast', delay: true },
      { name: '--sheet', context: '.sheet', delay: false },
      { name: '--pop', context: '.pop', delay: false },
      { name: '--card', context: '.card', delay: false },
    ]);
  expect(animationNamed(found, '--toast')).toMatchObject({
    value: { type: 'easing', duration: 320, bezier: [0, 0, 0.58, 1], delay: 50 },
    changed: false,
    disabled: false,
  });
});

test('a timing function that refers to another property shows what it resolves to', async () => {
  serveStylesheet(animations);
  appendElement('sheet');
  await renderSession();
  const found = await renderAnimations();

  await expect
    .poll(() => animationNamed(found, '--sheet')?.value)
    .toEqual({ type: 'easing', duration: 400, bezier: [0.2, 0, 0, 1], delay: 0 });
});

test('an edit writes each property it changes as one undo step, and shows exactly what was set', async () => {
  serveStylesheet(animations);
  const toast = appendElement('toast');
  const session = await renderSession();
  const found = await renderAnimations();
  await expect.poll(() => animationNamed(found, '--toast')?.entries[0].presence).toBe('applied');

  await found.act(() => animationNamed(found, '--toast')?.onValueChange(SPRING));
  const edited = [animationNamed(found, '--toast')?.value, valueOn(toast, '--toast-delay')];
  await session.act(() => session.result.current.undo());

  expect(edited).toEqual([SPRING, '0.05s']);
  expect(valueOn(toast, '--toast-timing-function')).toBe('ease-out');
  expect(valueOn(toast, '--toast-duration')).toBe('320ms');
});

test('a spring runs for its settle time along a linear() curve', async () => {
  serveStylesheet(animations);
  const toast = appendElement('toast');
  await renderSession();
  const found = await renderAnimations();
  await expect.poll(() => animationNamed(found, '--toast')?.entries[0].presence).toBe('applied');

  await found.act(() => animationNamed(found, '--toast')?.onValueChange({ ...SPRING, delay: 100 }));

  expect(valueOn(toast, '--toast-duration')).toMatch(/^\d+ms$/);
  expect(valueOn(toast, '--toast-timing-function')).toMatch(/^linear\(0, [\d., ]+, 1\)$/);
  expect(valueOn(toast, '--toast-delay')).toBe('0.1s');
});

test('an edit keeps a reference whose value it does not change', async () => {
  serveStylesheet(animations);
  const sheet = appendElement('sheet');
  await renderSession();
  const found = await renderAnimations();
  await expect.poll(() => animationNamed(found, '--sheet')?.value.type).toBe('easing');
  const shown = animationNamed(found, '--sheet')?.value;

  await found.act(() => {
    if (shown?.type === 'easing') animationNamed(found, '--sheet')?.onValueChange({ ...shown, duration: 600 });
  });

  expect([valueOn(sheet, '--sheet-duration'), valueOn(sheet, '--sheet-timing-function')]).toEqual([
    '600ms',
    'cubic-bezier(0.2, 0, 0, 1)',
  ]);
  expect(animationNamed(found, '--sheet')?.entries[1].value).toBe('var(--ease-standard)');
});

test('an animation written in seconds shows exactly what was set', async () => {
  serveStylesheet(animations);
  const pop = appendElement('pop');
  await renderSession();
  const found = await renderAnimations();
  await expect.poll(() => animationNamed(found, '--pop')?.entries[0].presence).toBe('applied');
  const time: Animation = { type: 'time', duration: 750, bounce: 0.3, delay: 0 };

  await found.act(() => animationNamed(found, '--pop')?.onValueChange(time));

  expect(animationNamed(found, '--pop')?.value).toEqual(time);
  expect(valueOn(pop, '--pop-duration')).toMatch(/^\d+(\.\d+)?s$/);
});

test('a duration that refers to another property defaults to what it resolves to', async () => {
  serveStylesheet(animations);
  appendElement('card');
  await renderSession();
  const found = await renderAnimations();

  await expect
    .poll(() => animationNamed(found, '--card')?.defaultValue)
    .toEqual({ type: 'easing', duration: 400, bezier: [0.25, 0.1, 0.25, 1], delay: 0 });
});

test('reset restores every property of the animation', async () => {
  serveStylesheet(animations);
  const toast = appendElement('toast');
  await renderSession();
  const found = await renderAnimations();
  await expect.poll(() => animationNamed(found, '--toast')?.entries[0].presence).toBe('applied');
  await found.act(() => animationNamed(found, '--toast')?.onValueChange(SPRING));

  await found.act(() => animationNamed(found, '--toast')?.onReset());

  expect(animationNamed(found, '--toast')?.changed).toBe(false);
  expect([valueOn(toast, '--toast-duration'), valueOn(toast, '--toast-timing-function')]).toEqual([
    '320ms',
    'ease-out',
  ]);
});

async function renderAnimations() {
  return renderHook(() => usePropertyAnimations());
}

function animationNamed(found: Awaited<ReturnType<typeof renderAnimations>>, name: string) {
  return found.result.current.find((animation) => animation.name === name);
}

function appendElement(className: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  document.body.append(element);
  onTestFinished(() => element.remove());
  return element;
}

function valueOn(element: Element, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim();
}
