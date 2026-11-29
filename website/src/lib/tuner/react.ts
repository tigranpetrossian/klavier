import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Animation } from './animation';
import { detachProperty, pointProperty, propertyTargets, startPropertyTuning } from './runtime/custom-properties';
import { propertyId } from './runtime/declaration-model';
import {
  animationWrites,
  defaultAnimation,
  findPropertyAnimations,
  propertyAnimationEntries,
  shownAnimation,
  type PropertyAnimation,
} from './runtime/property-animations';
import {
  closeOpenStep,
  endPreviews,
  previewValues,
  redoStep,
  resetAllValues,
  resetValues,
  saveValues,
  sessionState,
  setValues,
  startSession,
  storeEntries,
  storeEntry,
  subscribeToStore,
  undoStep,
  type SessionState,
  type ValueWrite,
} from './runtime/session-store';
import { createBrowserStorage } from './runtime/session-storage';
import { watchStepBoundaries } from './runtime/step-boundaries';
import type { ConstantEntry, PropertyEntry, SaveState, TunableEntry, TuningStorage } from './runtime/value-types';

export type { Color } from './tunable';
export type { ColorModel, ConstantType } from './shared/constant-type';
export type {
  ConstantEntry,
  HistoryStep,
  Presence,
  PropertyEntry,
  PropertyType,
  SaveState,
  SkippedValue,
  SourceLocation,
  TunableEntry,
  TuningStorage,
  ValueChange,
} from './runtime/value-types';
export { createBrowserStorage, createMemoryStorage } from './runtime/session-storage';

export type ValueControl<T> = {
  value: T;
  defaultValue: T;
  changed: boolean;
  disabled: boolean;
  onValueChange(value: T): boolean;
  onPreviewChange(value: T | null): boolean;
  onReset(): void;
};

export type ConstantControl<T> = ValueControl<T> & { entry: ConstantEntry | null };

export type PropertyControl<T = string> = ValueControl<T> & {
  entry: PropertyEntry | null;
  targets: readonly string[];
  pointTo(name: string): boolean;
  detach(): boolean;
};

export type PropertyAnimationControl = ValueControl<Animation> & {
  id: string;
  name: string;
  context: string;
  entries: readonly PropertyEntry[];
  delay: boolean;
};

export type PropertyCodec<T> = {
  empty: T;
  parse(css: string): T | null;
  format(value: T, current: string): string;
};

export type ConstantCodec<S, T> = {
  check(value: unknown): value is S;
  parse(source: S): T | null;
  format(value: T, current: S): S;
};

export type PropertyOptions = { context?: string };

export type TuningSessionControls = {
  changedCount: number;
  undoIds: readonly string[] | null;
  redoIds: readonly string[] | null;
  saveState: SaveState;
  undo(): void;
  redo(): void;
  commitUndo(): void;
  resetAll(): void;
  save(): Promise<void>;
};

const NO_ENTRIES: readonly TunableEntry[] = [];
const NO_TARGETS: readonly string[] = [];
const DEFAULT_CONTEXT = ':root';
const TEXT: PropertyCodec<string> = { empty: '', parse: (css) => css, format: (value) => value };
const SERVER_SESSION_STATE: SessionState = {
  changedCount: 0,
  undoIds: null,
  redoIds: null,
  saveState: { status: 'idle' },
};

export function useTunable<T>(id: string, check: (value: unknown) => value is T, fallback: T): ConstantControl<T>;
export function useTunable<S, T>(id: string, codec: ConstantCodec<S, T>, fallback: T): ConstantControl<T>;
export function useTunable<S, T>(
  id: string,
  source: ((value: unknown) => value is T) | ConstantCodec<S, T>,
  fallback: T
): ConstantControl<T> {
  const entry = useSyncExternalStore(subscribeToStore, () => storeEntry(id), noEntry);
  return useMemo(
    () =>
      typeof source === 'function' ? checkedControl(entry, source, fallback) : codedControl(entry, source, fallback),
    [entry, source, fallback]
  );
}

export function useProperty(name: string, options?: PropertyOptions & { codec?: never }): PropertyControl;
export function useProperty<T>(
  name: string,
  options: PropertyOptions & { codec: PropertyCodec<T> }
): PropertyControl<T>;
export function useProperty<T>(
  name: string,
  { context = DEFAULT_CONTEXT, codec }: PropertyOptions & { codec?: PropertyCodec<T> } = {}
): PropertyControl<T> | PropertyControl {
  const entries = useTunables();
  return useMemo(() => {
    const entry = entries.find((candidate) => candidate.id === propertyId(name, context));
    return codec === undefined ? propertyControl(entry, TEXT) : propertyControl(entry, codec);
  }, [entries, name, context, codec]);
}

export function useTunables(): readonly TunableEntry[] {
  return useSyncExternalStore(subscribeToStore, storeEntries, () => NO_ENTRIES);
}

export function usePropertyAnimations(): readonly PropertyAnimationControl[] {
  const entries = useTunables();
  return useMemo(() => findPropertyAnimations(entries).map(propertyAnimationControl), [entries]);
}

export type TuningSessionOptions = { storage?: TuningStorage };

export function useTuningSession({ storage }: TuningSessionOptions = {}): TuningSessionControls {
  const state = useSyncExternalStore(subscribeToStore, sessionState, serverSessionState);
  const [chosenStorage] = useState(() => storage ?? createBrowserStorage());
  useEffect(() => {
    const stopSession = startSession(chosenStorage);
    const stopPropertyTuning = startPropertyTuning();
    const stopStepBoundaries = watchStepBoundaries();
    return () => {
      stopStepBoundaries();
      stopPropertyTuning();
      stopSession();
    };
  }, [chosenStorage]);
  return useMemo(
    () => ({
      ...state,
      undo: undoStep,
      redo: redoStep,
      commitUndo: closeOpenStep,
      resetAll: resetAllValues,
      save: saveValues,
    }),
    [state]
  );
}

function checkedControl<T>(
  entry: TunableEntry | undefined,
  check: (value: unknown) => value is T,
  fallback: T
): ConstantControl<T> {
  if (entry?.kind !== 'constant' || !check(entry.value) || !check(entry.defaultValue)) {
    return { ...missingControl(fallback), entry: null };
  }
  return enabledConstantControl(entry, entry.value, entry.defaultValue, (next) => next);
}

function codedControl<S, T>(
  entry: TunableEntry | undefined,
  codec: ConstantCodec<S, T>,
  fallback: T
): ConstantControl<T> {
  if (entry?.kind !== 'constant') return { ...missingControl(fallback), entry: null };
  const { value: current, defaultValue } = entry;
  if (!codec.check(current) || !codec.check(defaultValue)) return { ...missingControl(fallback), entry: null };
  const value = codec.parse(current) ?? codec.parse(defaultValue) ?? fallback;
  const write = (next: T) => codec.format(next, current);
  return enabledConstantControl(entry, value, codec.parse(defaultValue) ?? value, write);
}

function enabledConstantControl<T>(
  entry: ConstantEntry,
  value: T,
  defaultValue: T,
  write: (value: T) => unknown
): ConstantControl<T> {
  const { id, changed } = entry;
  return {
    entry,
    value,
    defaultValue,
    changed,
    disabled: false,
    ...valueHandlers<T>([id], (next) => [{ id, value: write(next) }]),
  };
}

function propertyControl<T>(entry: TunableEntry | undefined, codec: PropertyCodec<T>): PropertyControl<T> {
  if (entry?.kind !== 'property') {
    return { ...missingControl(codec.empty), entry: null, targets: NO_TARGETS, pointTo: refuse, detach: refuse };
  }
  const { id, changed, editable } = entry;
  const value = shownValue(entry, codec);
  return {
    entry,
    value,
    defaultValue: codec.parse(entry.defaultValue) ?? value,
    changed,
    disabled: !editable,
    ...valueHandlers<T>([id], (next) => [{ id, value: codec.format(next, entry.value) }]),
    targets: propertyTargets(id),
    pointTo: (name) => pointProperty(id, name),
    detach: () => detachProperty(id),
  };
}

function propertyAnimationControl(animation: PropertyAnimation): PropertyAnimationControl {
  const entries = propertyAnimationEntries(animation);
  const value = shownAnimation(animation);
  return {
    id: animation.id,
    name: animation.name,
    context: animation.context,
    entries,
    value,
    defaultValue: defaultAnimation(animation),
    changed: entries.some((entry) => entry.changed),
    disabled: entries.some((entry) => !entry.editable),
    delay: animation.delay !== null,
    ...valueHandlers<Animation>(
      entries.map((entry) => entry.id),
      (next) => animationWrites(animation, value, next)
    ),
  };
}

function shownValue<T>(entry: PropertyEntry, codec: PropertyCodec<T>): T {
  const resolved = entry.resolved === null ? null : codec.parse(entry.resolved);
  return codec.parse(entry.value) ?? resolved ?? codec.parse(entry.defaultValue) ?? codec.empty;
}

function valueHandlers<T>(
  ids: readonly string[],
  writesOf: (value: T) => readonly ValueWrite[]
): Pick<ValueControl<T>, 'onValueChange' | 'onPreviewChange' | 'onReset'> {
  return {
    onValueChange: (next) => setValues(writesOf(next)),
    onPreviewChange: (next) => (next === null ? endPreviewsOf(ids) : previewValues(writesOf(next))),
    onReset: () => {
      resetValues(ids);
    },
  };
}

function missingControl<T>(fallback: T): ValueControl<T> {
  return {
    value: fallback,
    defaultValue: fallback,
    changed: false,
    disabled: true,
    onValueChange: refuse,
    onPreviewChange: refuse,
    onReset: () => {},
  };
}

function endPreviewsOf(ids: readonly string[]): boolean {
  endPreviews(ids);
  return true;
}

function refuse(): boolean {
  return false;
}

function noEntry(): undefined {
  return undefined;
}

function serverSessionState(): SessionState {
  return SERVER_SESSION_STATE;
}
