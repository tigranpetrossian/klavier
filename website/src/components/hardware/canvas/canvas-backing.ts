import type { CanvasRenderer } from './canvas-renderer';

type BackingObserver = { disconnect(): void };

function observeBacking(canvas: HTMLCanvasElement, renderer: CanvasRenderer, remeasure: () => void): BackingObserver {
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
  // A zoom can change the CSS size while the device pixel size stays put, which the device box alone never reports.
  const observeAfresh = () => {
    observer.unobserve(canvas);
    observer.observe(canvas, supportsDeviceBoxes() ? { box: 'device-pixel-content-box' } : undefined);
  };
  const pixelRatio = watchPixelRatio(observeAfresh);
  observeAfresh();
  return {
    disconnect: () => {
      pixelRatio.stop();
      observer.disconnect();
    },
  };
}

function watchPixelRatio(onChange: () => void): { stop(): void } {
  let stop: () => void = () => undefined;
  const watch = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const changed = () => {
      watch();
      onChange();
    };
    query.addEventListener('change', changed, { once: true });
    stop = () => query.removeEventListener('change', changed);
  };
  watch();
  return { stop: () => stop() };
}

function deviceExtent(reported: number | undefined, css: number, dpr: number): number {
  const expected = Math.round(css * dpr);
  return reported !== undefined && Math.abs(reported - expected) <= 1 ? reported : expected;
}

function supportsDeviceBoxes(): boolean {
  return 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
}

export { observeBacking };
