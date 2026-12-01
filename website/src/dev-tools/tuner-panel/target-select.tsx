import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { HeaderToggle } from './header-toggle';
import type { TargetSpec } from './panel-spec';
import { TARGETS, targetById } from './panel-targets';
import {
  Button,
  CheckmarkIcon,
  ChevronDownIcon,
  createIcon,
  DropdownMenu,
  Panel,
  Text,
  TUNER_SCOPE_CLASS_NAME,
} from '@/lib/tuner/ui';

type Hit = { target: TargetSpec; element: Element };

type Highlight = { label: string; box: DOMRect };

type PickOverlayProps = { container: Element | DocumentFragment; onPick(id: string): void; onCancel(): void };

const TARGET_KEY = 'tuner:panel-target';
const PICK_LABEL = 'Pick on page';
const MENU_OFFSET = 4;
const LABEL_ROOM = 20;
const PAGE_INPUT_EVENTS: readonly (keyof WindowEventMap)[] = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'touchstart',
  'touchend',
];
const PICKING_CURSOR = '*, *::before, *::after { cursor: crosshair !important; }';
const CAPTURE = { capture: true };
const PASSIVE_CAPTURE = { capture: true, passive: true };
const TITLE_TRIGGER: CSSProperties = { gap: 'var(--space-1)', marginInline: 'calc(-1 * var(--space-2)) auto' };
const MENU: CSSProperties = { minWidth: 160 };
const HIGHLIGHT: CSSProperties = {
  position: 'fixed',
  zIndex: 2147483646,
  pointerEvents: 'none',
  border: '1px solid var(--figma-color-border-selected-strong)',
  borderRadius: 'var(--radius-small)',
  backgroundColor: 'color-mix(in srgb, var(--figma-color-bg-brand) 12%, transparent)',
};
const HIGHLIGHT_LABEL: CSSProperties = {
  position: 'absolute',
  left: -1,
  bottom: '100%',
  marginBlockEnd: 'var(--space-0_5)',
  paddingInline: 'var(--space-1)',
  borderRadius: 'var(--radius-small)',
  backgroundColor: 'var(--figma-color-bg-brand)',
  color: 'var(--figma-color-text-onbrand)',
  lineHeight: 'var(--space-4)',
  whiteSpace: 'nowrap',
};
const HIGHLIGHT_LABEL_INSIDE: CSSProperties = {
  ...HIGHLIGHT_LABEL,
  top: 'var(--space-0_5)',
  bottom: 'auto',
  left: 'var(--space-0_5)',
  margin: 0,
};

const CrosshairIcon = createIcon({
  displayName: 'Crosshair',
  path: (
    <path
      fill="none"
      stroke="var(--color-icon)"
      strokeLinecap="round"
      d="M17.5 12a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0ZM12 4.5v3M12 16.5v3M4.5 12h3M16.5 12h3"
    />
  ),
});

export function useSelectedTarget(): [target: TargetSpec, select: (id: string) => void] {
  const storedId = useSyncExternalStore(subscribeToNothing, readStoredTarget, noTargetOnServer);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const select = useCallback((id: string) => {
    setChosenId(id);
    writeStoredTarget(id);
  }, []);
  return [targetById(chosenId ?? storedId), select];
}

export function TargetMenu({ target, onSelect }: { target: TargetSpec; onSelect(id: string): void }) {
  const choose = (value: unknown) => {
    const next = TARGETS.find((candidate) => candidate.id === value);
    if (next !== undefined) onSelect(next.id);
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger render={<Button variant="text" size="small" style={TITLE_TRIGGER} />}>
        <Panel.Title>{target.label}</Panel.Title>
        <ChevronDownIcon size="4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner align="start" sideOffset={MENU_OFFSET}>
          <DropdownMenu.Popup style={MENU}>
            <DropdownMenu.RadioGroup value={target.id} onValueChange={choose}>
              {TARGETS.map((option) => (
                <DropdownMenu.RadioItem key={option.id} value={option.id} closeOnClick>
                  <DropdownMenu.RadioItemIndicator>
                    <CheckmarkIcon size="4" />
                  </DropdownMenu.RadioItemIndicator>
                  {option.label}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function TargetPicker({ onPick }: { onPick(id: string): void }) {
  const [container, setContainer] = useState<Element | DocumentFragment | null>(null);
  const pick = (id: string) => {
    setContainer(null);
    onPick(id);
  };
  return (
    <>
      <HeaderToggle
        label={PICK_LABEL}
        pressed={container !== null}
        onClick={(event) => setContainer(container === null ? overlayContainerOf(event.currentTarget) : null)}
      >
        <CrosshairIcon size="6" />
      </HeaderToggle>
      {container !== null && <PickOverlay container={container} onPick={pick} onCancel={() => setContainer(null)} />}
    </>
  );
}

function PickOverlay({ container, onPick, onCancel }: PickOverlayProps) {
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const hovered = useRef<Hit | null>(null);
  const hover = useEffectEvent((target: EventTarget | null) => {
    const hit = target === null ? null : hitAt(target);
    hovered.current = hit;
    setHighlight(hit === null ? null : highlightOf(hit));
  });
  const refresh = useEffectEvent(() => {
    const hit = hovered.current;
    setHighlight(hit === null || !hit.element.isConnected ? null : highlightOf(hit));
  });
  const pickAt = useEffectEvent((target: EventTarget | null) => {
    const hit = target === null ? null : hitAt(target);
    if (hit !== null) onPick(hit.target.id);
  });
  const cancel = useEffectEvent(() => onCancel());
  useDocumentStyle(PICKING_CURSOR);

  useEffect(() => {
    const trackPointer = (event: PointerEvent) => hover(isInTuner(event) ? null : event.target);
    const clearOnLeave = () => hover(null);
    const blockPageInput = (event: Event) => {
      if (isInTuner(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'click') pickAt(event.target);
    };
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      cancel();
    };
    window.addEventListener('pointermove', trackPointer, PASSIVE_CAPTURE);
    document.documentElement.addEventListener('pointerleave', clearOnLeave);
    for (const type of PAGE_INPUT_EVENTS) window.addEventListener(type, blockPageInput, CAPTURE);
    window.addEventListener('keydown', cancelOnEscape, CAPTURE);
    window.addEventListener('scroll', refresh, PASSIVE_CAPTURE);
    window.addEventListener('resize', refresh);
    return () => {
      window.removeEventListener('pointermove', trackPointer, PASSIVE_CAPTURE);
      document.documentElement.removeEventListener('pointerleave', clearOnLeave);
      for (const type of PAGE_INPUT_EVENTS) window.removeEventListener(type, blockPageInput, CAPTURE);
      window.removeEventListener('keydown', cancelOnEscape, CAPTURE);
      window.removeEventListener('scroll', refresh, PASSIVE_CAPTURE);
      window.removeEventListener('resize', refresh);
    };
  }, []);

  return highlight === null ? null : createPortal(<PickHighlight highlight={highlight} />, container);
}

function PickHighlight({ highlight: { label, box } }: { highlight: Highlight }) {
  const style: CSSProperties = { ...HIGHLIGHT, left: box.left, top: box.top, width: box.width, height: box.height };
  return (
    <div style={style}>
      <Text size="1" weight="strong" style={box.top < LABEL_ROOM ? HIGHLIGHT_LABEL_INSIDE : HIGHLIGHT_LABEL}>
        {label}
      </Text>
    </div>
  );
}

function useDocumentStyle(css: string): void {
  useEffect(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((adopted) => adopted !== sheet);
    };
  }, [css]);
}

function hitAt(target: EventTarget): Hit | null {
  let element = target instanceof Element ? target : null;
  while (element !== null) {
    const match = targetMatching(element);
    if (match !== undefined) return { target: match, element };
    element = element.parentElement;
  }
  return null;
}

function targetMatching(element: Element): TargetSpec | undefined {
  return TARGETS.find((target) => element.matches(target.selector));
}

function highlightOf({ target, element }: Hit): Highlight {
  return { label: target.label, box: element.getBoundingClientRect() };
}

function isInTuner(event: Event): boolean {
  return event
    .composedPath()
    .some((target) => target instanceof Element && target.classList.contains(TUNER_SCOPE_CLASS_NAME));
}

function overlayContainerOf(element: Element): Element | DocumentFragment {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root : document.body;
}

function readStoredTarget(): string | null {
  return ignoringFailures(() => sessionStorage.getItem(TARGET_KEY), null);
}

function writeStoredTarget(id: string): void {
  ignoringFailures(() => sessionStorage.setItem(TARGET_KEY, id), undefined);
}

function subscribeToNothing(): () => void {
  return () => {};
}

function noTargetOnServer(): null {
  return null;
}

function ignoringFailures<T>(run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    return fallback;
  }
}
