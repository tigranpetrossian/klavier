'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { readKitSettings, type KitSettings } from './kit-projection';
import { fitRadii, readKitTokens, resolveRadius, type CornerRadii, type KitTokens } from './kit-tokens';
import { lightField, type LightField } from './light-model';
import { resolveRig } from './light-rig';
import type { Shape } from './paint-ops';
import { paintLifted, type LiftedPart } from './painters/lifted-painter';
import { paintParts } from './painters/paint-parts';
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

const EMPTY_FRAME: CanvasFrame = { ops: [], moving: false };
const NO_MOTION: ReadonlyMap<number, number> = new Map();
const SETTLE_EVENTS = ['transitionend', 'animationend'] as const;

function LiftedCanvas({ part, className, overflow = 0, children }: LiftedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [registry] = useState(createCanvasRegistry);
  const liftedRef = useRef<Lifted | null>(null);
  const partRef = useRef(part);
  const [status, setStatus] = useState<CanvasStatus>('pending');

  useLayoutEffect(() => {
    partRef.current = part;
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const lifted = createLifted(canvas, overflow, registry, () => partRef.current, setStatus);
    liftedRef.current = lifted;
    return () => {
      lifted.dispose();
      liftedRef.current = null;
    };
  }, [overflow, registry]);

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
  canvas: HTMLCanvasElement,
  overflow: number,
  registry: CanvasRegistry,
  readPart: () => LiftedPart,
  onStatus: (status: CanvasStatus) => void
): Lifted {
  const state: LiftedState = { settings: null, light: null, tokens: null };
  const created = createCanvasRenderer(canvas, {
    paint: () => paintLiftedFrame(canvas, overflow, registry, readPart(), state),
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
  const sizes = observeBacking(canvas, renderer, remeasure);
  for (const type of SETTLE_EVENTS) owner?.addEventListener(type, remeasure);
  return {
    configure: (settings) => {
      state.settings = settings;
      state.light = lightField(resolveRig(settings.rig)) ?? state.light;
      state.tokens = readKitTokens(getComputedStyle(canvas), state.tokens);
      renderer.invalidate();
    },
    dispose: () => {
      for (const type of SETTLE_EVENTS) owner?.removeEventListener(type, remeasure);
      unsubscribe();
      sizes.disconnect();
      renderer.dispose();
    },
  };
}

function paintLiftedFrame(
  canvas: HTMLCanvasElement,
  overflow: number,
  registry: CanvasRegistry,
  part: LiftedPart,
  state: LiftedState
): CanvasFrame {
  const owner = canvas.parentElement;
  const { settings, light, tokens } = state;
  if (owner === null || settings === null || light === null || tokens === null) return EMPTY_FRAME;
  const box = ownerShape(owner, overflow);
  const scene = { light, screen: settings.materials.screen, recess: settings.materials.recess };
  const nested = registry.parts({ host: owner, dpr: window.devicePixelRatio, overflow });
  return {
    ops: [
      ...paintLifted(box, part, scene),
      ...paintParts(nested, { light, materials: settings.materials, tokens, motion: NO_MOTION }),
    ],
    moving: false,
  };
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
