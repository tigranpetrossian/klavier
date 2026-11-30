import { changedArea, snapToDeviceGrid, type PackedFrame } from './frame-diff';
import { bakeGrainTile, downscaleGrainTile, TEXELS_PER_CSS_PX, type GrainTexels } from './grain-tile';
import type { CssBox } from './kit-tokens';
import { packOp, type GrainTile, type PackedOp, type PaintOp } from './paint-ops';
import {
  createCanvasProgram,
  drawOps,
  GRAIN_RANGE,
  linkStatus,
  type CanvasProgram,
  type GrainTextures,
} from './canvas-shaders';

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

type GpuState = { program: CanvasProgram | null; tiles: Map<string, WebGLTexture>; linked: boolean };

type TileDensity = 'single' | 'double';

const DOUBLE_DENSITY_MIN_SCALE = 1.5;
const SPECKLE_SHIFT: Readonly<Record<TileDensity, number>> = { single: -0.0007, double: 0 };
const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: true,
  preserveDrawingBuffer: true,
};

function createCanvasRenderer(canvas: HTMLCanvasElement, options: CanvasRendererOptions): RendererResult {
  const gl = canvas.getContext('webgl2', { ...CONTEXT_ATTRIBUTES, alpha: options.transparent });
  if (gl === null) return { ok: false, reason: 'no-webgl2' };
  const gpu: GpuState = { program: null, tiles: new Map(), linked: false };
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
    if (area !== 'none') {
      drawFrame(gl, program, size, area, packed, options.transparent, (tile, density) =>
        tileTexture(gl, gpu, tile, density)
      );
    }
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
    gpu.tiles.clear();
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
  transparent: boolean,
  tiles: (tile: GrainTile, density: TileDensity) => WebGLTexture | null
): void {
  const scale = size.deviceWidth / Math.max(1, size.cssWidth);
  const density: TileDensity = scale < DOUBLE_DENSITY_MIN_SCALE ? 'single' : 'double';
  const region = area === 'all' ? 'all' : snapToDeviceGrid(area, scale);
  const visible = region === 'all' ? frame.ops : frame.ops.filter((op) => intersects(op.bounds, region));
  gl.viewport(0, 0, size.deviceWidth, size.deviceHeight);
  if (region === 'all') gl.disable(gl.SCISSOR_TEST);
  else scissorTo(gl, region, scale, size.deviceHeight);
  gl.clearColor(0, 0, 0, transparent ? 0 : 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const target = { width: size.deviceWidth, height: size.deviceHeight, scale, speckleShift: SPECKLE_SHIFT[density] };
  drawOps(gl, program, visible, frame.lights, target, (tile) =>
    grainTextures(tiles(tile, density), tiles(tile, 'double'))
  );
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

function tileTexture(
  gl: WebGL2RenderingContext,
  gpu: GpuState,
  tile: GrainTile,
  density: TileDensity
): WebGLTexture | null {
  const key = `${tile.seed}|${tile.softness}|${tile.stretch}|${tile.size}|${density}`;
  const cached = gpu.tiles.get(key);
  if (cached !== undefined) return cached;
  const texels = bakeTexels(tile, density);
  const encoded = new Uint8Array(texels.values.length);
  for (let index = 0; index < encoded.length; index++) {
    encoded[index] = Math.round(Math.min(1, Math.max(0, texels.values[index] / GRAIN_RANGE + 0.5)) * 255);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, texels.size, texels.size, 0, gl.RED, gl.UNSIGNED_BYTE, encoded);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gpu.tiles.set(key, texture);
  return texture;
}

function grainTextures(grain: WebGLTexture | null, speckle: WebGLTexture | null): GrainTextures | null {
  return grain === null || speckle === null ? null : { grain, speckle };
}

function bakeTexels(tile: GrainTile, density: TileDensity): GrainTexels {
  const texels = bakeGrainTile(tile, TEXELS_PER_CSS_PX);
  return density === 'double' ? texels : downscaleGrainTile(texels);
}

function releaseGpu(gl: WebGL2RenderingContext, gpu: GpuState): void {
  for (const texture of gpu.tiles.values()) gl.deleteTexture(texture);
  gpu.tiles.clear();
  if (gpu.program !== null) {
    gl.deleteProgram(gpu.program.program);
    gl.deleteBuffer(gpu.program.buffer);
    gl.deleteBuffer(gpu.program.lights);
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

function packOps(ops: readonly PaintOp[]): PackedOp[] {
  return ops.map(packOp).filter((op): op is PackedOp => op !== null);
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
