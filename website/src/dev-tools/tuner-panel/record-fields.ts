import type { ConstantControl, ValueControl } from '@/lib/tuner/react';

export type PlainRecord = Readonly<Record<string, unknown>>;

export const NO_RECORD: PlainRecord = {};

export function fieldControl<T>(
  record: ConstantControl<PlainRecord>,
  path: readonly string[],
  check: (value: unknown) => value is T,
  fallback: T
): ValueControl<T> {
  const value = valueAt(record.value, path);
  const defaultValue = valueAt(record.defaultValue, path);
  if (!check(value) || !check(defaultValue)) return disabledControl(fallback);
  const write = (next: T) => withValueAt(record.value, path, next);
  return {
    value,
    defaultValue,
    changed: !Object.is(value, defaultValue),
    disabled: record.disabled,
    onValueChange: (next) => record.onValueChange(write(next)),
    onPreviewChange: (next) => record.onPreviewChange(next === null ? null : write(next)),
    onReset: () => {
      record.onValueChange(write(defaultValue));
    },
  };
}

export function withDefaultsAt(
  record: ConstantControl<PlainRecord>,
  paths: readonly (readonly string[])[]
): PlainRecord {
  return paths.reduce((next, path) => withValueAt(next, path, valueAt(record.defaultValue, path)), record.value);
}

export function valueAt(value: unknown, path: readonly string[]): unknown {
  return path.reduce(childAt, value);
}

export function withValueAt(record: PlainRecord, path: readonly string[], next: unknown): PlainRecord {
  const [key, ...rest] = path;
  if (key === undefined) return record;
  return { ...record, [key]: replacedAt(record[key], rest, next) };
}

export function isRecord(value: unknown): value is PlainRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

function replacedAt(value: unknown, path: readonly string[], next: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return next;
  if (isList(value)) return value.with(Number(key), replacedAt(value[Number(key)], rest, next));
  return withValueAt(isRecord(value) ? value : NO_RECORD, path, next);
}

function childAt(value: unknown, key: string): unknown {
  if (isList(value)) return value[Number(key)];
  return isRecord(value) ? value[key] : undefined;
}

function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

function disabledControl<T>(fallback: T): ValueControl<T> {
  return {
    value: fallback,
    defaultValue: fallback,
    changed: false,
    disabled: true,
    onValueChange: () => false,
    onPreviewChange: () => false,
    onReset: () => undefined,
  };
}
