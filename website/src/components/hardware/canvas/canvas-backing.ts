import type { CanvasRenderer } from './canvas-renderer';

function observeBacking(canvas: HTMLCanvasElement, renderer: CanvasRenderer, remeasure: () => void): ResizeObserver {
  const observer = new ResizeObserver(([entry]) => {
    if (entry === undefined) return;
    const css = entry.contentBoxSize[0];
    const device = entry.devicePixelContentBoxSize?.[0];
    const dpr = window.devicePixelRatio;
    const cssWidth = css?.inlineSize ?? entry.contentRect.width;
    const cssHeight = css?.blockSize ?? entry.contentRect.height;
    remeasure();
    renderer.resize({
      cssWidth,
      cssHeight,
      deviceWidth: deviceExtent(device?.inlineSize, cssWidth, dpr),
      deviceHeight: deviceExtent(device?.blockSize, cssHeight, dpr),
    });
  });
  observer.observe(canvas, supportsDeviceBoxes() ? { box: 'device-pixel-content-box' } : undefined);
  return observer;
}

function deviceExtent(reported: number | undefined, css: number, dpr: number): number {
  const expected = Math.round(css * dpr);
  return reported !== undefined && Math.abs(reported - expected) <= 1 ? reported : expected;
}

function supportsDeviceBoxes(): boolean {
  return 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
}

export { observeBacking };
