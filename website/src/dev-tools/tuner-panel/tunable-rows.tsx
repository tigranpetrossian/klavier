import type { ReactNode } from 'react';
import type { ColorSpec, ConstantSpec, FieldSpec, NumberSpec, RowSpec, Unit } from './tunable-sections';
import {
  useProperty,
  useTunable,
  type ConstantControl,
  type PropertyCodec,
  type ValueControl,
} from '@/lib/tuner/react';
import {
  ColorField,
  CSS_COLOR,
  cssNumber,
  LightAngle,
  NumberField,
  ResetButton,
  Row,
  SliderField,
  SwitchField,
} from '@/lib/tuner/ui';

const NUMBER_CODECS: Record<Unit, PropertyCodec<number>> = {
  '': cssNumber(),
  px: cssNumber('px'),
  em: cssNumber('em'),
};
const HALF_TURN = 180;
const ANGLE_LAYOUT = { display: 'flex', alignItems: 'center', gap: 8 };
const NO_RECORD: PlainRecord = {};

type PlainRecord = Readonly<Record<string, unknown>>;

export function TunableRow({ spec }: { spec: RowSpec }) {
  if (spec.kind === 'number') return <NumberPropertyRow spec={spec} />;
  if (spec.kind === 'color') return <ColorPropertyRow spec={spec} />;
  if (spec.kind === 'field') return <FieldRow spec={spec} />;
  return <ConstantRow spec={spec} />;
}

function NumberPropertyRow({ spec }: { spec: NumberSpec }) {
  const control = useProperty(spec.name, { codec: NUMBER_CODECS[spec.unit] });
  return (
    <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
      <SliderField {...control} min={spec.min} max={spec.max} step={spec.step} suffix={spec.unit} />
    </LabeledRow>
  );
}

function ColorPropertyRow({ spec }: { spec: ColorSpec }) {
  const control = useProperty(spec.name, { codec: CSS_COLOR });
  return (
    <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
      <ColorField {...control} />
    </LabeledRow>
  );
}

function FieldRow({ spec }: { spec: FieldSpec }) {
  const material = useTunable(spec.id, isRecord, NO_RECORD);
  const { input } = spec;
  if (input.kind === 'color') {
    const control = fieldControl(material, spec.path, isString, '');
    return (
      <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
        <ColorField {...control} />
      </LabeledRow>
    );
  }
  if (input.kind === 'switch') {
    const control = fieldControl(material, spec.path, isBoolean, false);
    return (
      <SelfLabeledRow reset={<ResetButton {...control} />}>
        <SwitchField {...control} label={spec.label} />
      </SelfLabeledRow>
    );
  }
  const control = fieldControl(material, spec.path, isNumber, 0);
  if (input.kind === 'angle') {
    return (
      <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
        <div style={ANGLE_LAYOUT}>
          <LightAngle value={control.value} onValueChange={control.onValueChange} />
          <NumberField {...control} min={-HALF_TURN} max={HALF_TURN} step={1} suffix="°" />
        </div>
      </LabeledRow>
    );
  }
  return (
    <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
      <SliderField
        {...control}
        min={input.min}
        max={input.max}
        step={input.step}
        suffix={input.suffix}
        allowedUnits={input.allowedUnits}
        scale={input.scale}
        precision={input.precision}
        curve={input.curve}
      />
    </LabeledRow>
  );
}

function ConstantRow({ spec }: { spec: ConstantSpec }) {
  const control = useTunable(spec.id, isNumber, spec.fallback);
  return (
    <LabeledRow label={spec.label} reset={<ResetButton {...control} />}>
      <SliderField {...control} min={spec.min} max={spec.max} step={spec.step} />
    </LabeledRow>
  );
}

type LabeledRowProps = { label: string; reset: ReactNode; children: ReactNode };

function LabeledRow({ label, reset, children }: LabeledRowProps) {
  return (
    <Row.Root>
      <Row.Field span={2}>
        <Row.Label>{label}</Row.Label>
        {children}
      </Row.Field>
      <Row.Rail>{reset}</Row.Rail>
    </Row.Root>
  );
}

function SelfLabeledRow({ reset, children }: Omit<LabeledRowProps, 'label'>) {
  return (
    <Row.Root>
      <Row.Field span={2}>{children}</Row.Field>
      <Row.Rail>{reset}</Row.Rail>
    </Row.Root>
  );
}

function fieldControl<T>(
  material: ConstantControl<PlainRecord>,
  path: readonly string[],
  check: (value: unknown) => value is T,
  fallback: T
): ValueControl<T> {
  const value = valueAt(material.value, path);
  const defaultValue = valueAt(material.defaultValue, path);
  if (!check(value) || !check(defaultValue)) return disabledControl(fallback);
  const write = (next: T) => withValueAt(material.value, path, next);
  return {
    value,
    defaultValue,
    changed: !Object.is(value, defaultValue),
    disabled: material.disabled,
    onValueChange: (next) => material.onValueChange(write(next)),
    onPreviewChange: (next) => material.onPreviewChange(next === null ? null : write(next)),
    onReset: () => {
      material.onValueChange(write(defaultValue));
    },
  };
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

function valueAt(record: PlainRecord, path: readonly string[]): unknown {
  let current: unknown = record;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function withValueAt(record: PlainRecord, path: readonly string[], next: unknown): PlainRecord {
  const [key, ...rest] = path;
  if (key === undefined) return record;
  const child = record[key];
  return { ...record, [key]: rest.length === 0 ? next : withValueAt(isRecord(child) ? child : NO_RECORD, rest, next) };
}

function isRecord(value: unknown): value is PlainRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}
