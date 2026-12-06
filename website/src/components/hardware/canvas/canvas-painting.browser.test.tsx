import type { CSSProperties } from 'react';
import { expect, onTestFinished, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { Backdrop } from '../backdrop';
import { Knob } from '../knob';
import { Lamp } from '../lamp';
import { Meter } from '../meter';
import { Screen } from '../screen';
import { Surface } from '../surface';
import { Toggle } from '../toggle';
import { KitScene } from './kit-scene';

const CONTAINER_STYLE = 'position: fixed; left: 0; top: 0;';
const SCENE_STYLE: CSSProperties = { width: 400, height: 220, padding: 24, boxSizing: 'border-box' };
const SURFACE_STYLE: CSSProperties = { display: 'flex', alignItems: 'center', gap: 20, height: '100%' };
const BARE_SCENE_STYLE: CSSProperties = { width: 400, height: 220 };
const BACKDROP_SIZED_SURFACE_STYLE: CSSProperties = { position: 'absolute', inset: 0, padding: 0 };
const MAIN_CANVAS = '.hw-Canvas';
const SCREEN_OVERLAY = '.hw-ScreenOverlay';
const KNOB_SIZE = 64;
const METER_LEVELS = [0.6, 0.3];
const STABLE_FRAMES = 3;
const STABLE_MS = 300;
const CANVAS_READY_TIMEOUT = 10_000;
const SETTLE_TIMEOUT = 20_000;
const TEST_TIMEOUT = 60_000;

type SceneState = { pressed: boolean; turn: number; lamp: boolean; meter: boolean };

type PixelBox = { left: number; top: number; right: number; bottom: number };

const INITIAL_SCENE: SceneState = { pressed: false, turn: 0.2, lamp: true, meter: false };
const TURNED_SCENE: SceneState = { ...INITIAL_SCENE, turn: 0.7 };
const UNLIT_SCENE: SceneState = { ...TURNED_SCENE, lamp: false };
const METERED_SCENE: SceneState = { ...UNLIT_SCENE, meter: true };
const FINAL_SCENE: SceneState = { ...METERED_SCENE, pressed: true };

test(
  'a scene edited into its final state paints the same pixels as the final scene mounted fresh',
  async () => {
    const container = fixedContainer();
    const screen = await render(<Scene {...INITIAL_SCENE} />, { container: freshMountPoint(container) });
    let released = await settledPixels(container);
    for (const scene of [TURNED_SCENE, UNLIT_SCENE, METERED_SCENE]) {
      await screen.rerender(<Scene {...scene} />);
      released = await settledPixels(container);
    }
    const toggle = deviceBoxOf(elementIn(container, '.hw-Key'), canvasIn(container));
    await screen.rerender(<Scene {...FINAL_SCENE} />);
    const edited = await settledPixels(container);
    await screen.unmount();
    await render(<Scene {...FINAL_SCENE} />, { container: freshMountPoint(container) });
    const fresh = await settledPixels(container);

    expect(distinctColors(fresh)).toBeGreaterThan(1);
    expect(differingPixels(released, edited, toggle)).toBeGreaterThan(0);
    expect(differingPixels(edited, fresh)).toBe(0);
  },
  TEST_TIMEOUT
);

test(
  'a screen overlay in a scene without a surface is lit as if a surface covered the backdrop',
  async () => {
    const container = fixedContainer();
    const bare = await render(<ScreenScene surface={false} />, { container: freshMountPoint(container) });
    const withoutSurface = await settledPixels(container, SCREEN_OVERLAY);
    await bare.unmount();
    await render(<ScreenScene surface />, { container: freshMountPoint(container) });
    const withSurface = await settledPixels(container, SCREEN_OVERLAY);

    expect(distinctColors(withSurface)).toBeGreaterThan(1);
    expect(differingPixels(withoutSurface, withSurface)).toBe(0);
  },
  TEST_TIMEOUT
);

function ScreenScene({ surface }: { surface: boolean }) {
  const screen = <Screen>440 Hz</Screen>;
  return (
    <KitScene style={BARE_SCENE_STYLE}>
      <Backdrop />
      {surface ? <Surface style={BACKDROP_SIZED_SURFACE_STYLE}>{screen}</Surface> : screen}
    </KitScene>
  );
}

function Scene({ pressed, turn, lamp, meter }: SceneState) {
  return (
    <KitScene style={SCENE_STYLE}>
      <Backdrop />
      <Surface style={SURFACE_STYLE}>
        <Toggle aria-label="Power" pressed={pressed} onPressedChange={() => {}} />
        <Knob aria-label="Gain" size={KNOB_SIZE} value={turn} onValueChange={() => {}} />
        {lamp && <Lamp on />}
        {meter && <Meter aria-label="Level" levels={METER_LEVELS} />}
      </Surface>
    </KitScene>
  );
}

function fixedContainer(): HTMLElement {
  const container = document.createElement('div');
  container.style.cssText = CONTAINER_STYLE;
  document.body.append(container);
  onTestFinished(() => container.remove());
  return container;
}

function freshMountPoint(container: HTMLElement): HTMLElement {
  const mountPoint = document.createElement('div');
  container.replaceChildren(mountPoint);
  return mountPoint;
}

async function settledPixels(container: HTMLElement, selector = MAIN_CANVAS): Promise<ImageData> {
  await expect
    .poll(() => elementIn(container, '.hw-KitScene').dataset.canvas, { timeout: CANVAS_READY_TIMEOUT })
    .toBe('ready');
  await expect.poll(() => readinessOf(canvasIn(container, selector)), { timeout: CANVAS_READY_TIMEOUT }).toBe('ready');
  const deadline = performance.now() + SETTLE_TIMEOUT;
  let previous = readPixels(canvasIn(container, selector));
  let stableFrames = 0;
  let stableSince = performance.now();
  while (stableFrames < STABLE_FRAMES || performance.now() - stableSince < STABLE_MS) {
    if (performance.now() > deadline) throw new Error('The canvas kept changing');
    await nextFrame();
    const current = readPixels(canvasIn(container, selector));
    if (differingPixels(previous, current) === 0) {
      stableFrames++;
    } else {
      stableFrames = 0;
      stableSince = performance.now();
    }
    previous = current;
  }
  return previous;
}

function readPixels(canvas: HTMLCanvasElement): ImageData {
  const copy = new OffscreenCanvas(canvas.width, canvas.height);
  const context = copy.getContext('2d', { colorSpace: 'display-p3' });
  if (context === null) throw new Error('No 2D context to read pixels with');
  context.drawImage(canvas, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function differingPixels(first: ImageData, second: ImageData, box: PixelBox = wholeImage(first)): number {
  if (first.width !== second.width || first.height !== second.height) return first.width * first.height;
  let count = 0;
  for (let y = box.top; y < box.bottom; y++) {
    for (let x = box.left; x < box.right; x++) {
      const at = (y * first.width + x) * 4;
      if (!samePixel(first.data, second.data, at)) count++;
    }
  }
  return count;
}

function samePixel(first: Uint8ClampedArray, second: Uint8ClampedArray, at: number): boolean {
  return (
    first[at] === second[at] &&
    first[at + 1] === second[at + 1] &&
    first[at + 2] === second[at + 2] &&
    first[at + 3] === second[at + 3]
  );
}

function distinctColors(image: ImageData): number {
  const colors = new Set<number>();
  for (let at = 0; at < image.data.length; at += 4) {
    colors.add((image.data[at] << 16) | (image.data[at + 1] << 8) | image.data[at + 2]);
  }
  return colors.size;
}

function wholeImage(image: ImageData): PixelBox {
  return { left: 0, top: 0, right: image.width, bottom: image.height };
}

function deviceBoxOf(element: HTMLElement, canvas: HTMLCanvasElement): PixelBox {
  const box = element.getBoundingClientRect();
  const origin = canvas.getBoundingClientRect();
  const scale = canvas.width / origin.width;
  return {
    left: Math.floor((box.left - origin.left) * scale),
    top: Math.floor((box.top - origin.top) * scale),
    right: Math.ceil((box.right - origin.left) * scale),
    bottom: Math.ceil((box.bottom - origin.top) * scale),
  };
}

function canvasIn(container: HTMLElement, selector = MAIN_CANVAS): HTMLCanvasElement {
  const canvas = elementIn(container, selector);
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error(`${selector} is not a canvas`);
  return canvas;
}

function readinessOf(canvas: HTMLCanvasElement): string | undefined {
  return canvas.closest<HTMLElement>('[data-canvas]')?.dataset.canvas;
}

function elementIn(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector(selector);
  if (!(element instanceof HTMLElement)) throw new Error(`Nothing matches ${selector}`);
  return element;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
