'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { classNames } from '../class-names';
import { projectKit, readKitSettings, type KitProjection, type KitSettings } from './kit-projection';
import { readKitTokens, type CssBox, type KitTokens } from './kit-tokens';
import { lightField, stageOf, type LightField } from './light-model';
import { packLights } from './paint-ops';
import { motionGoal, paintParts, stageBoxOf } from './painters/paint-parts';
import { StageContext, type StageSource } from './stage-context';
import { isMoving, motionValue, retarget, type Motion } from './part-motion';
import { observeBacking } from './canvas-backing';
import { createCanvasRegistry, elementScale, remeasureCanvases, type CanvasRegistry } from './canvas-registry';
import { createCanvasRenderer, type CanvasFrame, type CanvasStatus } from './canvas-renderer';
import { CanvasContext } from './use-canvas-part';
import './canvas-fallback.css';

type CanvasReadiness = 'pending' | 'ready' | 'unavailable';

type KitCanvas = { configure(settings: KitSettings): void; dispose(): void };

type KitCanvasState = {
  settings: KitSettings | null;
  light: LightField | null;
  tokens: KitTokens | null;
  status: CanvasStatus;
  readonly motions: Map<number, Motion>;
};

type KitCanvasParts = {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly registry: CanvasRegistry;
};

const HOLD_EVENTS = ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'keyup'] as const;
const EMPTY_FRAME: CanvasFrame = { ops: [], lights: new Float32Array(), moving: false };
const FIRST_PAINT_READINESS: CanvasReadiness = 'pending';
const NO_SCRIPT_STYLE = '.hw-KitScene { opacity: 1; }';

function KitScene({ children, className, style, ...props }: ComponentProps<'div'>) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const kitCanvasRef = useRef<KitCanvas | null>(null);
  const settingsRef = useRef<KitSettings | null>(null);
  const [registry] = useState(createCanvasRegistry);
  const [stage] = useState<StageSource>(() => ({
    locate: () => locateStage(hostRef.current, registry),
    subscribe: registry.subscribe,
  }));

  useLayoutEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (host === null || canvas === null) return;
    const kitCanvas = createKitCanvas({ host, canvas, registry });
    if (settingsRef.current !== null) kitCanvas.configure(settingsRef.current);
    kitCanvasRef.current = kitCanvas;
    return () => {
      kitCanvas.dispose();
      kitCanvasRef.current = null;
    };
  }, [registry]);

  useEffect(() => {
    settingsRef.current = readKitSettings();
    kitCanvasRef.current?.configure(settingsRef.current);
  }, []);

  const projection = projectKit(readKitSettings());

  useLayoutEffect(() => projectOnto(document.documentElement, projection), [projection]);

  return (
    <StageContext value={stage}>
      <CanvasContext value={registry}>
        <div
          {...props}
          ref={hostRef}
          className={classNames('hw-KitScene', className)}
          style={{ ...style, ...projection }}
          data-canvas={FIRST_PAINT_READINESS}
        >
          <noscript>
            <style>{NO_SCRIPT_STYLE}</style>
          </noscript>
          <canvas ref={canvasRef} className="hw-Canvas" aria-hidden role="presentation" />
          {children}
        </div>
      </CanvasContext>
    </StageContext>
  );
}

function projectOnto(element: HTMLElement, projection: KitProjection): () => void {
  for (const [name, value] of Object.entries(projection)) element.style.setProperty(name, value);
  return () => {
    for (const name of Object.keys(projection)) element.style.removeProperty(name);
  };
}

function createKitCanvas(parts: KitCanvasParts): KitCanvas {
  const { host, canvas, registry } = parts;
  const showReadiness = (next: CanvasReadiness) => {
    host.dataset.canvas = next;
  };
  const state: KitCanvasState = {
    settings: null,
    light: null,
    tokens: null,
    status: 'pending',
    motions: new Map(),
  };
  let readiness: CanvasReadiness = FIRST_PAINT_READINESS;
  showReadiness(readiness);
  const publish = () => {
    const next = readinessOf(state.status);
    if (next === readiness) return;
    readiness = next;
    showReadiness(next);
  };
  const created = createCanvasRenderer(canvas, {
    paint: () => {
      const frame = paintScene(parts, state);
      publish();
      return frame;
    },
    onStatus: (status) => {
      state.status = status;
      publish();
    },
    transparent: false,
  });
  if (!created.ok) {
    showReadiness('unavailable');
    return { configure: () => undefined, dispose: () => undefined };
  }
  const renderer = created.renderer;
  const readTokens = () => {
    state.tokens = readKitTokens(getComputedStyle(host), state.tokens);
  };
  readTokens();
  const unsubscribe = registry.subscribe(() => {
    readTokens();
    renderer.invalidate();
  });
  const remeasure = () => registry.remeasure();
  const sizes = observeBacking(canvas, renderer, remeasure);
  const boxes = new ResizeObserver(remeasure);
  boxes.observe(host);
  document.fonts.addEventListener('loadingdone', remeasure);
  const unwatchHotStylesheets = watchHotStylesheetsInDevelopment();
  const resample = () => renderer.invalidate();
  for (const type of HOLD_EVENTS) document.addEventListener(type, resample, true);
  return {
    configure: (settings) => {
      state.settings = settings;
      readTokens();
      renderer.invalidate();
    },
    dispose: () => {
      document.fonts.removeEventListener('loadingdone', remeasure);
      unwatchHotStylesheets();
      for (const type of HOLD_EVENTS) document.removeEventListener(type, resample, true);
      boxes.disconnect();
      sizes.disconnect();
      unsubscribe();
      renderer.dispose();
    },
  };
}

function paintScene({ host, registry }: KitCanvasParts, state: KitCanvasState): CanvasFrame {
  const { settings, tokens } = state;
  if (settings === null || tokens === null) return EMPTY_FRAME;
  const measured = registry.parts({ host, dpr: window.devicePixelRatio });
  const stageBox = stageBoxOf(measured);
  if (stageBox === null) return EMPTY_FRAME;
  const light = lightField(settings.rig, stageOf(stageBox)) ?? state.light;
  if (light === null) return EMPTY_FRAME;
  state.light = light;
  const now = performance.now();
  const motion = new Map<number, number>();
  let moving = false;
  for (const part of measured) {
    const goal = motionGoal(part, settings.materials);
    if (goal === null) continue;
    const next = retarget(state.motions.get(part.id), goal.target, now, goal.tween);
    state.motions.set(part.id, next);
    motion.set(part.id, motionValue(next, now));
    moving ||= isMoving(next, now);
  }
  for (const id of state.motions.keys()) if (!motion.has(id)) state.motions.delete(id);
  const scene = { light, materials: settings.materials, tokens, motion };
  return { ops: paintParts(measured, scene), lights: packLights(light), moving };
}

function locateStage(host: HTMLElement | null, registry: CanvasRegistry): CssBox | null {
  if (host === null) return null;
  const box = stageBoxOf(registry.parts({ host, dpr: window.devicePixelRatio }));
  if (box === null) return null;
  const origin = host.getBoundingClientRect();
  const scale = elementScale(host);
  return {
    x: origin.left + box.x * scale,
    y: origin.top + box.y * scale,
    width: box.width * scale,
    height: box.height * scale,
  };
}

function readinessOf(status: CanvasStatus): CanvasReadiness {
  if (status === 'unavailable') return 'unavailable';
  return status === 'ready' ? 'ready' : 'pending';
}

function watchHotStylesheetsInDevelopment(): () => void {
  if (process.env.NODE_ENV !== 'development') return () => undefined;
  const stylesheetSwaps = new MutationObserver(remeasureCanvases);
  stylesheetSwaps.observe(document.head, { childList: true });
  return () => stylesheetSwaps.disconnect();
}

export { KitScene };
