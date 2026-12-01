import type { CSSProperties, ReactNode } from 'react';
import { FALLBACK_MOTION, motionCodec } from './motion-codec';
import {
  grainRows,
  type ColorRowSpec,
  type ColorSource,
  type ConstantSource,
  type FieldSource,
  type GrainRowSpec,
  type LightRowSpec,
  type MotionRowSpec,
  type NumberCell,
  type NumberPropertySource,
  type NumberSource,
  type PairRowSpec,
  type RowSpec,
  type SliderRowSpec,
  type SwitchRowSpec,
  type Unit,
} from './panel-spec';
import {
  fieldControl,
  isBoolean,
  isNumber,
  isRecord,
  isString,
  NO_RECORD,
  valueAt,
  withDefaultsAt,
} from './record-fields';
import type { AnimationType } from '@/lib/tuner/animation';
import { useProperty, useTunable, type PropertyCodec, type ValueControl } from '@/lib/tuner/react';
import {
  AnimationField,
  ColorField,
  CSS_COLOR,
  cssNumber,
  LightAngle,
  NoiseIcon,
  NumberField,
  PanelPopover,
  ResetButton,
  Row,
  SliderField,
  SwitchField,
} from '@/lib/tuner/ui';

type ControlChildren<T> = { children(control: ValueControl<T>): ReactNode };

const NUMBER_CODECS: Record<Unit, PropertyCodec<number>> = {
  '': cssNumber(),
  px: cssNumber('px'),
  em: cssNumber('em'),
};
const HALF_TURN = 180;
const EASING_ONLY: readonly AnimationType[] = ['easing'];
const SUMMARY_DECIMALS = 3;
const GRAIN_POPOVER: CSSProperties = { width: 280 };
const FIRST_LINE_LABEL: CSSProperties = { alignSelf: 'start', lineHeight: 'var(--space-6)' };
const DIRECTION_LAYOUT: CSSProperties = { display: 'flex', gap: 'var(--space-2)' };
const DIRECTION_INPUTS: CSSProperties = { display: 'flex', flex: 1, flexDirection: 'column', gap: 'var(--space-2)' };

export function TunableRow({ row }: { row: RowSpec }) {
  switch (row.kind) {
    case 'slider':
      return <SliderRow row={row} />;
    case 'pair':
      return <PairRow row={row} />;
    case 'color':
      return <ColorRow row={row} />;
    case 'switch':
      return <SwitchRow row={row} />;
    case 'light':
      return <LightRow row={row} />;
    case 'grain':
      return <GrainRow row={row} />;
    case 'motion':
      return <MotionRow row={row} />;
  }
}

export function rowKey(row: RowSpec): string {
  if (row.kind === 'pair') return row.cells.map((cell) => sourceKey(cell.source)).join('+');
  if (row.kind === 'light') return `${row.id}:${row.angle.join('.')}`;
  return sourceKey(row.source);
}

function SliderRow({ row }: { row: SliderRowSpec }) {
  return (
    <NumberValue source={row.source}>
      {(control) => (
        <LabeledRow label={row.label} reset={<ResetButton {...control} />}>
          <SliderField {...control} {...row.format} />
        </LabeledRow>
      )}
    </NumberValue>
  );
}

function PairRow({ row }: { row: PairRowSpec }) {
  const [first, second] = row.cells;
  if (first.source.kind === 'field' && second.source.kind === 'field' && first.source.id === second.source.id) {
    return (
      <FieldPairRow cells={[first, second]} id={first.source.id} paths={[first.source.path, second.source.path]} />
    );
  }
  return (
    <NumberValue source={first.source}>
      {(firstControl) => (
        <NumberValue source={second.source}>
          {(secondControl) => (
            <PairLayout
              cells={[first, second]}
              controls={[firstControl, secondControl]}
              onReset={() => {
                if (firstControl.changed) firstControl.onReset();
                if (secondControl.changed) secondControl.onReset();
              }}
            />
          )}
        </NumberValue>
      )}
    </NumberValue>
  );
}

type FieldPairRowProps = {
  cells: readonly [NumberCell, NumberCell];
  id: string;
  paths: readonly [readonly string[], readonly string[]];
};

function FieldPairRow({ cells, id, paths }: FieldPairRowProps) {
  const record = useTunable(id, isRecord, NO_RECORD);
  const controls: PairLayoutProps['controls'] = [
    fieldControl(record, paths[0], isNumber, 0),
    fieldControl(record, paths[1], isNumber, 0),
  ];
  return (
    <PairLayout cells={cells} controls={controls} onReset={() => record.onValueChange(withDefaultsAt(record, paths))} />
  );
}

type PairLayoutProps = {
  cells: readonly [NumberCell, NumberCell];
  controls: readonly [ValueControl<number>, ValueControl<number>];
  onReset(): void;
};

function PairLayout({ cells, controls, onReset }: PairLayoutProps) {
  return (
    <Row.Root>
      {cells.map((cell, index) => (
        <Row.Field key={cell.label}>
          <Row.Label>{cell.label}</Row.Label>
          <NumberField {...controls[index]} {...cell.format} />
        </Row.Field>
      ))}
      <Row.Rail>
        <ResetButton changed={controls.some((control) => control.changed)} onReset={onReset} />
      </Row.Rail>
    </Row.Root>
  );
}

function ColorRow({ row }: { row: ColorRowSpec }) {
  return (
    <ColorValue source={row.source}>
      {(control) => (
        <LabeledRow label={row.label} reset={<ResetButton {...control} />}>
          <ColorField {...control} />
        </LabeledRow>
      )}
    </ColorValue>
  );
}

function SwitchRow({ row }: { row: SwitchRowSpec }) {
  return (
    <FieldValue source={row.source} check={isBoolean} fallback={false}>
      {(control) => (
        <Row.Root>
          <Row.Field span={2}>
            <SwitchField {...control} label={row.label} />
          </Row.Field>
          <Row.Rail>
            <ResetButton {...control} />
          </Row.Rail>
        </Row.Root>
      )}
    </FieldValue>
  );
}

function LightRow({ row }: { row: LightRowSpec }) {
  const record = useTunable(row.id, isRecord, NO_RECORD);
  const angle = fieldControl(record, row.angle, isNumber, 0);
  const intensity = fieldControl(record, row.intensity, isNumber, 0);
  const reset = () => record.onValueChange(withDefaultsAt(record, [row.angle, row.intensity]));
  return (
    <LabeledRow
      label={row.label}
      labelStyle={FIRST_LINE_LABEL}
      reset={<ResetButton changed={angle.changed || intensity.changed} onReset={reset} />}
    >
      <div style={DIRECTION_LAYOUT}>
        <LightAngle value={angle.value} onValueChange={angle.onValueChange} />
        <div style={DIRECTION_INPUTS}>
          <NumberField {...angle} aria-label="Angle" min={-HALF_TURN} max={HALF_TURN} step={1} suffix="°" />
          <NumberField {...intensity} {...row.format} aria-label="Intensity" />
        </div>
      </div>
    </LabeledRow>
  );
}

function GrainRow({ row }: { row: GrainRowSpec }) {
  const record = useTunable(row.source.id, isRecord, NO_RECORD);
  const grain = valueAt(record.value, row.source.path);
  return (
    <Row.Root>
      <Row.Field span={2}>
        <PanelPopover.Root>
          <PanelPopover.Toggle
            icon={<NoiseIcon size="6" />}
            label={row.label}
            summary={grainSummary(grain)}
            disabled={record.disabled}
          />
          <PanelPopover.Popup style={GRAIN_POPOVER}>
            <PanelPopover.Header>
              <PanelPopover.Title>{row.label}</PanelPopover.Title>
              <PanelPopover.Controls>
                <PanelPopover.Close />
              </PanelPopover.Controls>
            </PanelPopover.Header>
            <PanelPopover.Body>
              {grainRows(row.source).map((grainRow) => (
                <TunableRow key={rowKey(grainRow)} row={grainRow} />
              ))}
            </PanelPopover.Body>
          </PanelPopover.Popup>
        </PanelPopover.Root>
      </Row.Field>
    </Row.Root>
  );
}

function MotionRow({ row }: { row: MotionRowSpec }) {
  const control = useTunable(row.source.id, motionCodec(row.source.path), FALLBACK_MOTION);
  return (
    <Row.Root>
      <Row.Field span={2}>
        <AnimationField {...control} label={row.label} types={EASING_ONLY} delay={false} />
      </Row.Field>
    </Row.Root>
  );
}

type LabeledRowProps = { label: string; labelStyle?: CSSProperties; reset: ReactNode; children: ReactNode };

function LabeledRow({ label, labelStyle, reset, children }: LabeledRowProps) {
  return (
    <Row.Root inline>
      <Row.Field span={2}>
        <Row.Label style={labelStyle}>{label}</Row.Label>
        {children}
      </Row.Field>
      <Row.Rail>{reset}</Row.Rail>
    </Row.Root>
  );
}

function NumberValue({ source, children }: { source: NumberSource } & ControlChildren<number>) {
  if (source.kind === 'property') return <NumberPropertyValue source={source}>{children}</NumberPropertyValue>;
  if (source.kind === 'constant') return <ConstantValue source={source}>{children}</ConstantValue>;
  return (
    <FieldValue source={source} check={isNumber} fallback={0}>
      {children}
    </FieldValue>
  );
}

function ColorValue({ source, children }: { source: ColorSource } & ControlChildren<string>) {
  if (source.kind === 'property') return <ColorPropertyValue name={source.name}>{children}</ColorPropertyValue>;
  return (
    <FieldValue source={source} check={isString} fallback="">
      {children}
    </FieldValue>
  );
}

function NumberPropertyValue({ source, children }: { source: NumberPropertySource } & ControlChildren<number>) {
  return children(useProperty(source.name, { codec: NUMBER_CODECS[source.unit] }));
}

function ColorPropertyValue({ name, children }: { name: string } & ControlChildren<string>) {
  return children(useProperty(name, { codec: CSS_COLOR }));
}

function ConstantValue({ source, children }: { source: ConstantSource } & ControlChildren<number>) {
  return children(useTunable(source.id, isNumber, source.fallback));
}

type FieldValueProps<T> = {
  source: FieldSource;
  check: (value: unknown) => value is T;
  fallback: T;
} & ControlChildren<T>;

function FieldValue<T>({ source, check, fallback, children }: FieldValueProps<T>) {
  const record = useTunable(source.id, isRecord, NO_RECORD);
  return children(fieldControl(record, source.path, check, fallback));
}

function grainSummary(grain: unknown): string {
  const amount = valueAt(grain, ['amount']);
  const size = valueAt(grain, ['size']);
  if (!isNumber(amount) || !isNumber(size)) return '';
  return `${roundForSummary(amount)}, size ${roundForSummary(size)}`;
}

function roundForSummary(value: number): number {
  return Number(value.toFixed(SUMMARY_DECIMALS));
}

function sourceKey(source: NumberSource | ColorSource): string {
  if (source.kind === 'field') return `${source.id}:${source.path.join('.')}`;
  if (source.kind === 'constant') return source.id;
  return source.name;
}
