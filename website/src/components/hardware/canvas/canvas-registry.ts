import { fitRadii, resolveRadius, snapBox, type CornerRadii, type CssBox } from './kit-tokens';
import type { Shape } from './paint-ops';

type CanvasPart =
  | { readonly kind: 'backdrop' }
  | { readonly kind: 'surface' }
  | { readonly kind: 'rule' }
  | { readonly kind: 'key-bay' }
  | { readonly kind: 'slider-slot' }
  | {
      readonly kind: 'key';
      readonly shape: 'rect' | 'round' | 'square';
      readonly latched: boolean;
      readonly segment: SegmentSlot | null;
    }
  | { readonly kind: 'segmented'; readonly checked: number }
  | { readonly kind: 'lamp'; readonly shape: 'pill' | 'round'; readonly on: boolean }
  | {
      readonly kind: 'knob';
      readonly turn: number;
      readonly scale: 'none' | 'arc' | 'dots' | 'lit-dots';
      readonly sweep: number;
      readonly dots: number;
    }
  | { readonly kind: 'screen'; readonly window: 'glass' | 'meter' }
  | { readonly kind: 'glass' }
  | { readonly kind: 'slider-tick'; readonly rank: 'major' | 'minor' }
  | { readonly kind: 'slider-thumb'; readonly orientation: 'vertical' | 'horizontal'; readonly turn: number }
  | {
      readonly kind: 'slider-strips';
      readonly orientation: 'vertical' | 'horizontal';
      readonly turn: number;
      readonly fill: boolean;
      readonly meter: number | null;
    }
  | { readonly kind: 'meter-segment'; readonly zone: 'signal' | 'peak'; readonly lit: boolean };

type SegmentSlot = { readonly group: string; readonly index: number; readonly count: number };

type PartBoxes = {
  readonly border: Shape;
  readonly padding: Shape;
  readonly margin: number;
  readonly marks: readonly Shape[];
};

type MeasuredPart = {
  readonly id: number;
  readonly owner: number | null;
  readonly part: CanvasPart;
  readonly boxes: PartBoxes;
  readonly held: boolean;
};

type CanvasRegistry = {
  register(part: CanvasPart, element: PartElement): number;
  update(id: number, part: CanvasPart): void;
  unregister(id: number): void;
  parts(measurement: Measurement): readonly MeasuredPart[];
  remeasure(): void;
  subscribe(listener: () => void): () => void;
};

type PartElement = HTMLElement;

type Entry = { readonly id: number; part: CanvasPart; readonly element: PartElement; boxes: PartBoxes | null };

type Measurement = { readonly host: HTMLElement; readonly dpr: number; readonly overflow?: number };

const HELD = ':active:not([data-disabled]):not(:disabled)';
const PSEUDO_ELEMENTS = ['::before', '::after'];

const liveCanvases = new Set<CanvasRegistry>();

function createCanvasRegistry(): CanvasRegistry {
  const entries: Entry[] = [];
  const listeners = new Set<() => void>();
  let nextId = 1;
  let owners: readonly (number | null)[] | null = null;
  let resizes: ResizeObserver | null = null;
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const invalidate = () => {
    for (const entry of entries) entry.boxes = null;
    notify();
  };
  const observe = (element: PartElement) => {
    resizes ??= new ResizeObserver(invalidate);
    resizes.observe(element);
  };
  const registry: CanvasRegistry = {
    register: (part, element) => {
      const id = nextId++;
      entries.push({ id, part, element, boxes: null });
      entries.sort(byDocumentOrder);
      owners = null;
      observe(element);
      invalidate();
      return id;
    },
    update: (id, part) => {
      const entry = entries.find((candidate) => candidate.id === id);
      if (entry === undefined || samePart(entry.part, part)) return;
      entry.part = part;
      invalidate();
    },
    unregister: (id) => {
      const index = entries.findIndex((entry) => entry.id === id);
      if (index === -1) return;
      const [removed] = entries.splice(index, 1);
      owners = null;
      if (removed !== undefined) resizes?.unobserve(removed.element);
      invalidate();
    },
    parts: (measurement) => {
      const found = owners ?? entries.map((_, index) => ownerOf(entries, index));
      owners = found;
      return entries.map((entry, index) => ({
        id: entry.id,
        owner: found[index],
        part: entry.part,
        boxes: boxesOf(entry, measurement),
        held: entry.element.matches(HELD),
      }));
    },
    remeasure: invalidate,
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) liveCanvases.add(registry);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) liveCanvases.delete(registry);
      };
    },
  };
  return registry;
}

function remeasureCanvases(): void {
  for (const registry of liveCanvases) registry.remeasure();
}

function ownerOf(entries: readonly Entry[], index: number): number | null {
  const element = entries[index].element;
  for (let candidate = index - 1; candidate >= 0; candidate--) {
    const owner = entries[candidate];
    if (owner.element !== element && owner.element.contains(element)) return owner.id;
  }
  return null;
}

function boxesOf(entry: Entry, measurement: Measurement): PartBoxes {
  entry.boxes ??= measureBoxes(entry.element, measurement);
  return entry.boxes;
}

function measureBoxes(element: PartElement, { host, dpr, overflow = 0 }: Measurement): PartBoxes {
  const origin = host.getBoundingClientRect();
  const scale = elementScale(host);
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const exact: CssBox = {
    x: (rect.left - origin.left) / scale + overflow,
    y: (rect.top - origin.top) / scale + overflow,
    width: rect.width / scale,
    height: rect.height / scale,
  };
  const border = snapBox(exact, dpr);
  const radii = fitRadii(
    [
      resolveRadius(style.borderTopLeftRadius, border),
      resolveRadius(style.borderTopRightRadius, border),
      resolveRadius(style.borderBottomRightRadius, border),
      resolveRadius(style.borderBottomLeftRadius, border),
    ],
    border
  );
  const widths = {
    top: Number.parseFloat(style.borderTopWidth) || 0,
    right: Number.parseFloat(style.borderRightWidth) || 0,
    bottom: Number.parseFloat(style.borderBottomWidth) || 0,
    left: Number.parseFloat(style.borderLeftWidth) || 0,
  };
  const padding: CssBox = {
    x: border.x + widths.left,
    y: border.y + widths.top,
    width: Math.max(0, border.width - widths.left - widths.right),
    height: Math.max(0, border.height - widths.top - widths.bottom),
  };
  const inner: CornerRadii = [
    Math.max(0, radii[0] - Math.max(widths.left, widths.top)),
    Math.max(0, radii[1] - Math.max(widths.right, widths.top)),
    Math.max(0, radii[2] - Math.max(widths.right, widths.bottom)),
    Math.max(0, radii[3] - Math.max(widths.left, widths.bottom)),
  ];
  return {
    border: { ...border, radii, rotation: 0 },
    padding: { ...padding, radii: inner, rotation: 0 },
    margin: Number.parseFloat(style.marginTop) || 0,
    marks: PSEUDO_ELEMENTS.flatMap((pseudo) => pseudoBox(element, pseudo, exact, dpr)),
  };
}

function elementScale(element: HTMLElement): number {
  const scale = Number.parseFloat(getComputedStyle(element).scale);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function pseudoBox(element: PartElement, pseudo: string, owner: CssBox, dpr: number): Shape[] {
  const style = getComputedStyle(element, pseudo);
  if (style.content === 'none' || style.display === 'none' || style.position !== 'absolute') return [];
  const box = snapBox(
    {
      x: owner.x + lengthOf(style.left),
      y: owner.y + lengthOf(style.top),
      width: lengthOf(style.width),
      height: lengthOf(style.height),
    },
    dpr
  );
  const radius = resolveRadius(style.borderTopLeftRadius, box);
  return [{ ...box, radii: [radius, radius, radius, radius], rotation: 0 }];
}

function lengthOf(text: string): number {
  return Number.parseFloat(text) || 0;
}

function byDocumentOrder(first: Entry, second: Entry): number {
  if (first.element === second.element) return 0;
  const position = first.element.compareDocumentPosition(second.element);
  return position & Node.DOCUMENT_POSITION_FOLLOWING || position & Node.DOCUMENT_POSITION_CONTAINED_BY ? -1 : 1;
}

function samePart(first: unknown, second: unknown): boolean {
  if (Object.is(first, second)) return true;
  if (typeof first !== 'object' || typeof second !== 'object' || first === null || second === null) return false;
  const firstEntries = Object.entries(first);
  return (
    firstEntries.length === Object.keys(second).length &&
    firstEntries.every(([key, value]) => samePart(value, Reflect.get(second, key)))
  );
}

export { createCanvasRegistry, elementScale, remeasureCanvases };
export type { CanvasPart, CanvasRegistry, MeasuredPart, Measurement, PartBoxes, PartElement, SegmentSlot };
