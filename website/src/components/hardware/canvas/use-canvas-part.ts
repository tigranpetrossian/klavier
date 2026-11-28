'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type RefCallback } from 'react';
import type { CanvasPart, CanvasRegistry, PartElement } from './canvas-registry';

type PartRefs = { readonly root: RefCallback<PartElement> };

const CanvasContext = createContext<CanvasRegistry | null>(null);

function useCanvasPart<P extends CanvasPart>(part: P): PartRefs {
  const registry = useContext(CanvasContext);
  const [element, setElement] = useState<PartElement | null>(null);
  const latest = useRef<CanvasPart>(part);
  const id = useRef<number | null>(null);

  useLayoutEffect(() => {
    latest.current = part;
    if (registry !== null && id.current !== null) registry.update(id.current, part);
  });

  useLayoutEffect(() => {
    if (registry === null || element === null) return;
    const registered = registry.register(latest.current, element);
    id.current = registered;
    return () => {
      registry.unregister(registered);
      id.current = null;
    };
  }, [registry, element]);

  return { root: setElement };
}

export { CanvasContext, useCanvasPart };
export type { PartRefs };
