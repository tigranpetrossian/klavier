import { changedArea, snapToDeviceGrid, type PackedFrame } from './frame-diff';
import type { CssBox } from './kit-tokens';
import { packOps, type PaintOp } from './paint-ops';
import { createCanvasProgram, drawOps, linkStatus, type CanvasProgram } from './canvas-shaders';

type CanvasStatus = 'pending' | 'ready' | 'unavailable' | 'lost';

type CanvasSize = {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly deviceWidth: number;
  readonly deviceHeight: number;
};

type CanvasFrame = { readonly ops: readonly PaintOp[]; readonly lights: Float32Array; readonly moving: boolean };

type CanvasRendererOptions = {
  readonly paint: () => CanvasFrame;
  readonly onStatus: (status: CanvasStatus) => void;
  readonly transparent: boolean;
};

type CanvasRenderer = {
  resize(size: CanvasSize): void;
  invalidate(): void;
  dispose(): void;
};

type RendererResult = { ok: true; renderer: CanvasRenderer } | { ok: false; reason: 'no-webgl2' };

type GpuState = { program: CanvasProgram | null; linked: boolean };

const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: true,
  preserveDrawingBuffer: true,
};
const DRAWING_BUFFER_COLOR_SPACE: PredefinedColorSpace = 'display-p3';

function createCanvasRenderer(canvas: HTMLCanvasElement, options: CanvasRendererOptions): RendererResult {
  const gl = canvas.getContext('webgl2', { ...CONTEXT_ATTRIBUTES, alpha: options.transparent });
  if (gl === null) return { ok: false, reason: 'no-webgl2' };
  gl.drawingBufferColorSpace = DRAWING_BUFFER_COLOR_SPACE;
  const gpu: GpuState = { program: null, linked: false };
  let size: CanvasSize | null = null;
  let requested = false;
  let drawn: PackedFrame | null = null;
  let frame = 0;
  let status: CanvasStatus = 'pending';
  let lost = false;

  const setStatus = (next: CanvasStatus) => {
    if (next === status) return;
    status = next;
    options.onStatus(next);
  };

  const schedule = () => {
    if (frame === 0 && !lost) frame = requestAnimationFrame(render);
  };

  const render = () => {
    frame = 0;
    if (lost || size === null || !requested) return;
    if (!gpu.linked) {
      const linked = settleProgram(gl, gpu);
      if (linked === 'pending') return schedule();
      if (linked === 'failed') return setStatus('unavailable');
    }
    const program = gpu.program;
    if (program === null) return;
    const painted = options.paint();
    if (painted.ops.length === 0) return;
    requested = false;
    const packed: PackedFrame = { ops: packOps(painted.ops), lights: painted.lights };
    const area = changedArea(drawn, packed);
    if (area !== 'none') drawFrame(gl, program, size, area, packed, options.transparent);
    drawn = packed;
    setStatus('ready');
    if (!painted.moving) return;
    requested = true;
    schedule();
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    gpu.program = null;
    gpu.linked = false;
    setStatus('lost');
  };

  const onRestored = () => {
    lost = false;
    setStatus('pending');
    startProgram(gl, gpu);
    requested = true;
    drawn = null;
    schedule();
  };

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  startProgram(gl, gpu);

  return {
    ok: true,
    renderer: {
      resize: (next) => {
        size = fitBacking(next, Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)));
        canvas.width = size.deviceWidth;
        canvas.height = size.deviceHeight;
        requested = true;
        drawn = null;
        if (gpu.linked && !lost) render();
        else schedule();
      },
      invalidate: () => {
        requested = true;
        schedule();
      },
      dispose: () => {
        cancelAnimationFrame(frame);
        frame = 0;
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        releaseGpu(gl, gpu);
      },
    },
  };
}

function startProgram(gl: WebGL2RenderingContext, gpu: GpuState): void {
  const created = createCanvasProgram(gl);
  gpu.program = created.ok ? created.program : null;
  gpu.linked = false;
}

function settleProgram(gl: WebGL2RenderingContext, gpu: GpuState): 'pending' | 'linked' | 'failed' {
  if (gpu.program === null) return 'failed';
  const status = linkStatus(gl, gpu.program);
  gpu.linked = status === 'linked';
  return status;
}

function drawFrame(
  gl: WebGL2RenderingContext,
  program: CanvasProgram,
  size: CanvasSize,
  area: CssBox | 'all',
  frame: PackedFrame,
  transparent: boolean
): void {
  const scale = size.deviceWidth / Math.max(1, size.cssWidth);
  const region = area === 'all' ? 'all' : snapToDeviceGrid(area, scale);
  const visible = region === 'all' ? frame.ops : frame.ops.filter((op) => intersects(op.bounds, region));
  gl.viewport(0, 0, size.deviceWidth, size.deviceHeight);
  if (region === 'all') gl.disable(gl.SCISSOR_TEST);
  else scissorTo(gl, region, scale, size.deviceHeight);
  gl.clearColor(0, 0, 0, transparent ? 0 : 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  drawOps(gl, program, visible, frame.lights, { width: size.deviceWidth, height: size.deviceHeight, scale });
  gl.disable(gl.SCISSOR_TEST);
}

function scissorTo(gl: WebGL2RenderingContext, snapped: CssBox, scale: number, deviceHeight: number): void {
  const left = Math.round(snapped.x * scale);
  const right = Math.round((snapped.x + snapped.width) * scale);
  const top = Math.round(snapped.y * scale);
  const bottom = Math.round((snapped.y + snapped.height) * scale);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(left, deviceHeight - bottom, right - left, bottom - top);
}

function releaseGpu(gl: WebGL2RenderingContext, gpu: GpuState): void {
  if (gpu.program !== null) {
    gl.deleteProgram(gpu.program.program);
    gl.deleteBuffer(gpu.program.buffer);
    gl.deleteBuffer(gpu.program.lights);
    gl.deleteTexture(gpu.program.disk);
  }
  gpu.program = null;
  gpu.linked = false;
}

function fitBacking(size: CanvasSize, limit: number): CanvasSize {
  const scale = Math.min(1, limit / Math.max(1, size.deviceWidth), limit / Math.max(1, size.deviceHeight));
  return {
    ...size,
    deviceWidth: Math.max(1, Math.floor(size.deviceWidth * scale)),
    deviceHeight: Math.max(1, Math.floor(size.deviceHeight * scale)),
  };
}

function intersects(first: CssBox, second: CssBox): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

export { createCanvasRenderer };
export type { CanvasFrame, CanvasRenderer, CanvasSize, CanvasStatus, RendererResult };
