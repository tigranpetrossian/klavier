import { expect, onTestFinished, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { Backdrop } from '../backdrop';
import { Knob } from '../knob';
import { Screen } from '../screen';
import { Slider } from '../slider';
import { Surface } from '../surface';
import { Toggle } from '../toggle';
import { KitScene } from './kit-scene';

const CANVAS_READY_TIMEOUT = 10_000;
const PART_SELECTORS = ['.hw-Backdrop', '.hw-Surface', '.hw-Key', '.hw-Knob', '.hw-SliderThumb', '.hw-Screen'];
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

test('the scene is pending until the canvas paints, then ready, and the screen overlay becomes ready', async () => {
  const screen = await render(<Panel />);
  const scene = page.elementLocator(elementIn(screen.container, '.hw-KitScene'));

  await expect.element(scene).toHaveAttribute('data-canvas', 'pending');
  await expect.element(scene, { timeout: CANVAS_READY_TIMEOUT }).toHaveAttribute('data-canvas', 'ready');
  const overlay = elementIn(screen.container, '.hw-ScreenOverlay');
  await expect.poll(() => overlay.dataset.canvas, { timeout: CANVAS_READY_TIMEOUT }).toBe('ready');
});

test('without WebGL2 the scene is unavailable and every part keeps a visible flat color', async () => {
  const getContext = HTMLCanvasElement.prototype.getContext;
  const stub = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    contextId: string,
    options?: unknown
  ) {
    return contextId === 'webgl2' ? null : getContext.call(this, contextId, options);
  });
  onTestFinished(() => stub.mockRestore());

  const screen = await render(<Panel />);
  const scene = page.elementLocator(elementIn(screen.container, '.hw-KitScene'));

  await expect.element(scene).toHaveAttribute('data-canvas', 'unavailable');
  const transparent = PART_SELECTORS.filter(
    (selector) => getComputedStyle(elementIn(screen.container, selector)).backgroundColor === TRANSPARENT
  );
  expect(transparent).toEqual([]);
});

test('losing the WebGL context returns the scene to pending until the context is restored', async () => {
  const screen = await render(<Panel />);
  const scene = page.elementLocator(elementIn(screen.container, '.hw-KitScene'));
  await expect.element(scene, { timeout: CANVAS_READY_TIMEOUT }).toHaveAttribute('data-canvas', 'ready');
  const context = contextLossOf(elementIn(screen.container, '.hw-Canvas'));

  context.loseContext();
  await expect.element(scene).toHaveAttribute('data-canvas', 'pending');
  context.restoreContext();

  await expect.element(scene, { timeout: CANVAS_READY_TIMEOUT }).toHaveAttribute('data-canvas', 'ready');
});

function Panel() {
  return (
    <KitScene style={{ padding: 24 }}>
      <Backdrop />
      <Surface style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Toggle aria-label="Power" pressed={false} onPressedChange={() => {}} />
        <Knob aria-label="Gain" value={0.5} onValueChange={() => {}} />
        <Slider aria-label="Level" value={0.5} onValueChange={() => {}} />
        <Screen>440 Hz</Screen>
      </Surface>
    </KitScene>
  );
}

function elementIn(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector(selector);
  if (!(element instanceof HTMLElement)) throw new Error(`Nothing matches ${selector}`);
  return element;
}

function contextLossOf(canvas: HTMLElement): WEBGL_lose_context {
  const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('webgl2') : null;
  const extension = context?.getExtension('WEBGL_lose_context') ?? null;
  if (extension === null) throw new Error('The canvas cannot simulate context loss');
  return extension;
}
