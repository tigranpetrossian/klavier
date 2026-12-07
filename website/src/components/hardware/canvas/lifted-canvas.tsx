'use client';

import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { readKitSettings, type KitSettings } from './kit-projection';
import { fitRadii, readKitTokens, resolveRadius, type CornerRadii, type CssBox, type KitTokens } from './kit-tokens';
import { lightField, stageOf, type LightField, type Stage } from './light-model';
import { packLights, type Shape } from './paint-ops';
import { paintLifted, type LiftedPart } from './painters/lifted-painter';
import { paintParts } from './painters/paint-parts';
import { StageContext, type StageSource } from './stage-context';
import { observeBacking } from './canvas-backing';
import { createCanvasRegistry, elementScale, type CanvasRegistry } from './canvas-registry';
import { createCanvasRenderer, type CanvasFrame, type CanvasStatus } from './canvas-renderer';
import { CanvasContext } from './use-canvas-part';

type LiftedCanvasProps = {
  readonly part: LiftedPart;
  readonly className: string;
  readonly overflow?: number;
  readonly children?: ReactNode;
};

type Lifted = { configure(settings: KitSettings): void; dispose(): void };

type LiftedState = { settings: KitSettings | null; light: LightField | null; tokens: KitTokens | null };

type LiftedSetup = {
  readonly canvas: HTMLCanvasElement;
  readonly overflow: number;
  readonly registry: CanvasRegistry;
  readonly stage: StageSource | null;
};

const EMPTY_FRAME: CanvasFrame = { ops: [], lights: new Float32Array(), moving: false };
const NO_MOTION: ReadonlyMap<number, number> = new Map();
const SETTLE_EVENTS = ['transitionend', 'animationend'] as const;

function LiftedCanvas({ part, className, overflow = 0, children }: LiftedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [registry] = useState(createCanvasRegistry);
  const stage = useContext(StageContext);
  const liftedRef = useRef<Lifted | null>(null);
  const partRef = useRef(part);
  const [status, setStatus] = useState<CanvasStatus>('pending');

  useLayoutEffect(() => {
    partRef.current = part;
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const lifted = createLifted({ canvas, overflow, registry, stage }, () => partRef.current, setStatus);
    liftedRef.current = lifted;
    return () => {
      lifted.dispose();
      liftedRef.current = null;
    };
  }, [overflow, registry, stage]);

  useEffect(() => {
    liftedRef.current?.configure(readKitSettings());
  });

  return (
    <CanvasContext value={registry}>
      <canvas
        ref={canvasRef}
        className={className}
        data-canvas={status === 'ready' ? 'ready' : 'pending'}
        style={{
          left: -overflow,
          top: -overflow,
          width: `calc(100% + ${overflow * 2}px)`,
          height: `calc(100% + ${overflow * 2}px)`,
        }}
        aria-hidden
        role="presentation"
      />
      {children}
    </CanvasContext>
  );
}

function createLifted(
  setup: LiftedSetup,
  readPart: () => LiftedPart,
  onStatus: (status: CanvasStatus) => void
): Lifted {
  const { canvas, registry, stage } = setup;
  const state: LiftedState = { settings: null, light: null, tokens: null };
  const created = createCanvasRenderer(canvas, {
    paint: () => paintLiftedFrame(setup, readPart(), state),
    onStatus,
    transparent: true,
  });
  if (!created.ok) {
    onStatus('unavailable');
    return { configure: () => undefined, dispose: () => undefined };
  }
  const renderer = created.renderer;
  const owner = canvas.parentElement;
  const remeasure = () => registry.remeasure();
  const unsubscribe = registry.subscribe(() => renderer.invalidate());
  const unsubscribeStage = stage?.subscribe(() => renderer.invalidate());
  const sizes = observeBacking(canvas, renderer, remeasure);
  for (const type of SETTLE_EVENTS) owner?.addEventListener(type, remeasure);
  return {
    configure: (settings) => {
      state.settings = settings;
      state.tokens = readKitTokens(getComputedStyle(canvas), state.tokens);
      renderer.invalidate();
    },
    dispose: () => {
      for (const type of SETTLE_EVENTS) owner?.removeEventListener(type, remeasure);
      unsubscribeStage?.();
      unsubscribe();
      sizes.disconnect();
      renderer.dispose();
    },
  };
}

function paintLiftedFrame(setup: LiftedSetup, part: LiftedPart, state: LiftedState): CanvasFrame {
  const { canvas, overflow, registry, stage } = setup;
  const owner = canvas.parentElement;
  const { settings, tokens } = state;
  if (owner === null || settings === null || tokens === null) return EMPTY_FRAME;
  const box = ownerShape(owner, overflow);
  const light = lightField(settings.rig, liftedStage(owner, overflow, box, stage)) ?? state.light;
  if (light === null) return EMPTY_FRAME;
  state.light = light;
  const { screen, recess, selector, keyBay } = settings.materials;
  const scene = { light, screen, recess, selector, keyBay };
  const nested = registry.parts({ host: owner, dpr: window.devicePixelRatio, overflow });
  return {
    ops: [
      ...paintLifted(box, part, scene),
      ...paintParts(nested, { light, materials: settings.materials, tokens, motion: NO_MOTION }),
    ],
    lights: packLights(light),
    moving: false,
  };
}

function liftedStage(owner: HTMLElement, overflow: number, box: CssBox, stage: StageSource | null): Stage {
  const located = stage?.locate() ?? null;
  if (located === null) return stageOf(box);
  const origin = owner.getBoundingClientRect();
  const scale = elementScale(owner);
  return stageOf({
    x: (located.x - origin.left) / scale + overflow,
    y: (located.y - origin.top) / scale + overflow,
    width: located.width / scale,
    height: located.height / scale,
  });
}

function ownerShape(owner: HTMLElement, overflow: number): Shape {
  const style = getComputedStyle(owner);
  const rect = owner.getBoundingClientRect();
  const scale = elementScale(owner);
  const box = { x: overflow, y: overflow, width: rect.width / scale, height: rect.height / scale };
  const radii: CornerRadii = fitRadii(
    [
      resolveRadius(style.borderTopLeftRadius, box),
      resolveRadius(style.borderTopRightRadius, box),
      resolveRadius(style.borderBottomRightRadius, box),
      resolveRadius(style.borderBottomLeftRadius, box),
    ],
    box
  );
  return { ...box, radii, rotation: 0 };
}

export { LiftedCanvas };
