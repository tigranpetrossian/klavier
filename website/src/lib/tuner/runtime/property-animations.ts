import { animationFromTiming, timingFromAnimation, type Animation, type CubicBezier } from '../animation';
import { propertyId } from './declaration-model';
import type { ValueWrite } from './session-store';
import type { PropertyEntry, TunableEntry } from './value-types';

export type PropertyAnimation = {
  readonly id: string;
  readonly name: string;
  readonly context: string;
  readonly duration: PropertyEntry;
  readonly timingFunction: PropertyEntry;
  readonly delay: PropertyEntry | null;
};

type Part = 'duration' | 'timingFunction' | 'delay';

type AnimationPart = { readonly part: Part; readonly name: string; readonly entry: PropertyEntry };

const PART_SUFFIXES: readonly (readonly [Part, string])[] = [
  ['duration', '-duration'],
  ['timingFunction', '-timing-function'],
  ['delay', '-delay'],
];
const PROPERTY_PREFIX = '--';
const CSS_TIME = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(ms|s)\s*$/i;
const SECONDS = 's';
const MS_PER_SECOND = 1000;
const TIME_DECIMALS = 6;
const INITIAL_TIMING_FUNCTION: CubicBezier = [0.25, 0.1, 0.25, 1];

export function findPropertyAnimations(entries: readonly TunableEntry[]): readonly PropertyAnimation[] {
  const groups = Map.groupBy(entries.flatMap(animationPartOf), ({ name, entry }) => propertyId(name, entry.context));
  return [...groups].flatMap(([id, parts]) => propertyAnimationOf(id, parts) ?? []);
}

export function propertyAnimationEntries({ duration, timingFunction, delay }: PropertyAnimation): PropertyEntry[] {
  return delay === null ? [duration, timingFunction] : [duration, timingFunction, delay];
}

export function shownAnimation(animation: PropertyAnimation): Animation {
  return animationOf(animation, (entry) => [entry.value, entry.resolved, entry.defaultValue]);
}

export function defaultAnimation(animation: PropertyAnimation): Animation {
  return animationOf(animation, (entry) => [entry.defaultValue, entry.value, entry.resolved]);
}

export function animationWrites(animation: PropertyAnimation, shown: Animation, next: Animation): ValueWrite[] {
  const before = timingFromAnimation(shown);
  const after = timingFromAnimation(next);
  const { duration, timingFunction, delay } = animation;
  const writes = [
    keptOrWritten(duration, before.duration === after.duration, formatTime(after.duration, duration.value)),
    keptOrWritten(timingFunction, before.easing === after.easing, after.easing),
  ];
  if (delay === null) return writes;
  return [...writes, keptOrWritten(delay, before.delay === after.delay, formatTime(after.delay, delay.value))];
}

function animationPartOf(entry: TunableEntry): AnimationPart[] {
  if (entry.kind !== 'property') return [];
  return PART_SUFFIXES.flatMap(([part, suffix]) => {
    const name = entry.name.slice(0, -suffix.length);
    return entry.name.endsWith(suffix) && name.length > PROPERTY_PREFIX.length ? [{ part, name, entry }] : [];
  });
}

function propertyAnimationOf(id: string, parts: readonly AnimationPart[]): PropertyAnimation | null {
  const entryOf = (part: Part) => parts.find((candidate) => candidate.part === part)?.entry ?? null;
  const duration = entryOf('duration');
  const timingFunction = entryOf('timingFunction');
  if (duration === null || timingFunction === null) return null;
  return { id, name: parts[0].name, context: duration.context, duration, timingFunction, delay: entryOf('delay') };
}

function animationOf(
  animation: PropertyAnimation,
  textsOf: (entry: PropertyEntry) => readonly (string | null)[]
): Animation {
  const duration = firstRead(textsOf(animation.duration), parseTime) ?? 0;
  const delay = animation.delay === null ? 0 : (firstRead(textsOf(animation.delay), parseTime) ?? 0);
  const easings = textsOf(animation.timingFunction);
  const read = firstRead(easings, (easing) => animationFromTiming({ duration, easing, delay }));
  return read ?? { type: 'easing', duration, bezier: INITIAL_TIMING_FUNCTION, delay };
}

function firstRead<T>(texts: readonly (string | null)[], read: (text: string) => T | null): T | null {
  for (const text of texts) {
    const value = text === null ? null : read(text);
    if (value !== null) return value;
  }
  return null;
}

function keptOrWritten(entry: PropertyEntry, unchanged: boolean, text: string): ValueWrite {
  return { id: entry.id, value: unchanged ? entry.value : text };
}

function parseTime(text: string): number | null {
  const match = CSS_TIME.exec(text);
  if (!match) return text.trim() === '0' ? 0 : null;
  const ms = Number(match[1]) * (match[2].toLowerCase() === SECONDS ? MS_PER_SECOND : 1);
  return Number(ms.toFixed(TIME_DECIMALS));
}

function formatTime(ms: number, current: string): string {
  const inSeconds = CSS_TIME.exec(current)?.[2].toLowerCase() === SECONDS;
  return inSeconds ? `${ms / MS_PER_SECOND}s` : `${ms}ms`;
}
