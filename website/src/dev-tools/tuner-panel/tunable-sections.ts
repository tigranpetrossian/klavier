import type { SliderCurve } from '@/lib/tuner/ui';

export type Unit = '' | 'px' | 'em';

export type NumberSpec = {
  kind: 'number';
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: Unit;
};

export type ColorSpec = { kind: 'color'; name: string; label: string };

export type ConstantSpec = {
  kind: 'constant';
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  fallback: number;
};

export type FieldInput =
  | {
      kind: 'number';
      min: number;
      max: number;
      step: number;
      suffix?: string;
      allowedUnits?: string[];
      scale?: number;
      precision?: number;
      curve?: SliderCurve;
    }
  | { kind: 'angle' }
  | { kind: 'color' }
  | { kind: 'switch' };

export type FieldSpec = { kind: 'field'; id: string; path: readonly string[]; label: string; input: FieldInput };

export type RowSpec = NumberSpec | ColorSpec | ConstantSpec | FieldSpec;

export type TabSpec = { title: string; rows: readonly RowSpec[] };

export type SectionSpec = { title: string; open: boolean } & (
  { rows: readonly RowSpec[] } | { tabs: readonly TabSpec[] }
);

const FINE_STEP = 0.01;
const DEFAULT_STRENGTH_MAX = 2;
const RECESS_SCALE_MAX = 4;
const SHADOW_SCALE_MAX = 4;
const DOME_MAX = 2;
const PERCENT = 100;
const TIMES = { suffix: '×', allowedUnits: ['x'] };
const RIG = 'light.rig';
const BACKDROP = 'kit.backdrop';
const SURFACE = 'kit.surface';
const RECESS = 'kit.recess';
const KEY = 'kit.key';
const KNOB = 'kit.knob';
const SLIDER = 'kit.slider';
const METER = 'kit.meter';
const SCREEN = 'kit.screen';
const LAMP = 'kit.lamp';
const COLOR: FieldInput = { kind: 'color' };
const GRAIN_SIZE: FieldInput = { kind: 'number', min: 128, max: 1024, step: 8 };
const EXPOSURE: FieldInput = { kind: 'number', min: -1, max: 1, step: 0.1, suffix: 'EV' };
const INTENSITY: FieldInput = { kind: 'number', min: 0.1, max: 20, step: 0.01, curve: 'log' };
const AMBIENT_INTENSITY: FieldInput = { kind: 'number', min: 0.02, max: 2, step: 0.01, curve: 'log' };
const FALLOFF: FieldInput = { kind: 'number', min: 0, max: 2, step: 0.05, suffix: 'EV' };
const ELEVATION: FieldInput = { kind: 'number', min: 10, max: 90, step: 1, suffix: '°' };
const LIGHT_SIZE: FieldInput = { kind: 'number', min: 2, max: 90, step: 0.1, suffix: '°', curve: 'log' };
const DISTANCE: FieldInput = { kind: 'number', min: 2, max: 50, step: 0.1, ...TIMES, curve: 'log' };
const DEPTH: FieldInput = { kind: 'number', min: 0.25, max: 4, step: 0.01, ...TIMES, curve: 'log' };
const AMOUNT: FieldInput = percent(DEFAULT_STRENGTH_MAX);

export const SECTIONS: readonly SectionSpec[] = [
  {
    title: 'Tone',
    open: true,
    rows: [
      field(RIG, 'exposure', 'Exposure', EXPOSURE),
      field(RIG, 'highlights', 'Highlights', AMOUNT),
      field(RIG, 'shadows', 'Shadows', AMOUNT),
    ],
  },
  {
    title: 'Lighting',
    open: true,
    tabs: [
      { title: 'Key', rows: lightFields('key') },
      { title: 'Fill', rows: lightFields('fill') },
      {
        title: 'Ambient',
        rows: [
          field(RIG, 'ambient.intensity', 'Intensity', AMBIENT_INTENSITY),
          field(RIG, 'ambient.color', 'Color', COLOR),
        ],
      },
      {
        title: 'Shadow',
        rows: [
          field(RIG, 'shadow.color', 'Color', COLOR),
          field(RIG, 'shadow.depth', 'Depth', DEPTH),
          field(RIG, 'shadow.occlusion', 'Occlusion', AMOUNT),
        ],
      },
    ],
  },
  {
    title: 'Recess',
    open: true,
    rows: [
      field(RECESS, 'depth', 'Depth', fine(1)),
      field(RECESS, 'highlight', 'Edge highlight', fine(1)),
      field(RECESS, 'shadow', 'Edge shadow', fine(1)),
      field(RECESS, 'edge', 'Edge width', { kind: 'number', min: 0, max: 3, step: 0.05 }),
      field(RECESS, 'softness', 'Edge softness', { kind: 'number', min: 0, max: 3, step: 0.05 }),
      field(RECESS, 'deepFloor', 'Floor, near light', COLOR),
      field(RECESS, 'floor', 'Floor, far from light', COLOR),
    ],
  },
  {
    title: 'Surface',
    open: true,
    rows: [
      field(SURFACE, 'color', 'Color', COLOR),
      field(SURFACE, 'roughness', 'Roughness', fine(1)),
      field(SURFACE, 'edge', 'Edge', COLOR),
      px('--surface-radius', 'Radius', 0, 64),
      px('--surface-padding', 'Padding', 12, 64),
      field(SURFACE, 'thickness', 'Thickness', { kind: 'number', min: 0, max: 12, step: 0.5 }),
      field(SURFACE, 'chamfer', 'Chamfer', fine(DEFAULT_STRENGTH_MAX)),
      field(SURFACE, 'vignette', 'Vignette', fine(DEFAULT_STRENGTH_MAX)),
      ...shadowFields(SURFACE, fine(DEFAULT_STRENGTH_MAX)),
      field(SURFACE, 'grain.amount', 'Grain', fine(1)),
      field(SURFACE, 'grain.size', 'Grain size', GRAIN_SIZE),
      field(SURFACE, 'grain.speckle.amount', 'Speckle', fine(1)),
      ...recessFields('kit.rule', 'recess', 'Rule'),
    ],
  },
  {
    title: 'Backdrop',
    open: false,
    rows: [
      color('--page-color', 'Page'),
      field(BACKDROP, 'glow', 'Glow', fine(0.4)),
      field(BACKDROP, 'grain.amount', 'Grain', fine(1)),
      field(BACKDROP, 'grain.size', 'Grain size', GRAIN_SIZE),
    ],
  },
  {
    title: 'Legend',
    open: false,
    rows: [
      color('--ink-color', 'Ink'),
      px('--legend-size', 'Size', 8, 16, 0.5),
      number('--legend-weight', 'Weight', 300, 800, 10),
      number('--legend-tracking', 'Tracking', -0.06, 0.12, 0.001, 'em'),
      strength('--legend-dim', 'Dim tone', 1),
    ],
  },
  {
    title: 'Lamp',
    open: false,
    rows: [
      field(RIG, 'lamp.color', 'Color', COLOR),
      field(RIG, 'lamp.glow', 'Glow', fine(DEFAULT_STRENGTH_MAX)),
      field(RIG, 'lamp.idleTint', 'Idle tint', fine(0.5)),
      field(LAMP, 'housing', 'Housing', COLOR),
    ],
  },
  {
    title: 'Knob',
    open: false,
    rows: [
      field(KNOB, 'cap', 'Cap', COLOR),
      ...finishFields(KNOB),
      field(KNOB, 'wall', 'Wall', COLOR),
      field(KNOB, 'pointer.color', 'Pointer', COLOR),
      field(KNOB, 'holeSize', 'Hole', { kind: 'number', min: 0, max: 0.1, step: 0.002 }),
      ...recessFields(KNOB, 'hole', 'Hole'),
      number('--knob-wall', 'Wall', 0, 0.1, 0.002),
      field(KNOB, 'wallShade', 'Wall shade', fine(1)),
      ...shadowFields(KNOB, { kind: 'number', min: 0, max: 0.3, step: 0.005 }),
      field(KNOB, 'bevel', 'Edge bevel', { kind: 'number', min: 0, max: 8, step: 0.25 }),
      ...edgeFields(KNOB),
      field(KNOB, 'brushed', 'Brushed', fine(1.5)),
      field(KNOB, 'streaks', 'Streaks', fine(DEFAULT_STRENGTH_MAX)),
      field(KNOB, 'pointer.length', 'Pointer length', { kind: 'number', min: 0.04, max: 0.45, step: 0.005 }),
      field(KNOB, 'pointer.width', 'Pointer width', { kind: 'number', min: 0.01, max: 0.08, step: 0.002 }),
      field(KNOB, 'pointer.inset', 'Pointer inset', { kind: 'number', min: 0, max: 0.3, step: 0.005 }),
      field(KNOB, 'scale.gap', 'Scale gap', { kind: 'number', min: 2, max: 24, step: 0.5 }),
      field(KNOB, 'scale.arcWidth', 'Arc width', { kind: 'number', min: 1, max: 6, step: 0.25 }),
      ...recessFields(KNOB, 'arc', 'Arc'),
      field(KNOB, 'scale.dotSize', 'Dot size', { kind: 'number', min: 1, max: 6, step: 0.25 }),
      field(KNOB, 'scale.printed', 'Printed dots', fine(1)),
      constant('knob.sweepDegrees', 'Sweep', 180, 330, 5, 270),
      constant('knob.dragDistance', 'Drag distance', 60, 400, 10, 180),
      constant('knob.fineFactor', 'Fine drag factor', 0.05, 1, 0.05, 0.2),
    ],
  },
  {
    title: 'Toggle and segments',
    open: false,
    rows: [
      field(KEY, 'cap', 'Cap', COLOR),
      ...finishFields(KEY),
      field(KEY, 'wall', 'Wall', COLOR),
      color('--key-legend-color', 'Legend'),
      px('--key-height', 'Height', 20, 48),
      px('--key-radius', 'Radius', 0, 24, 0.5),
      px('--key-round-size', 'Round size', 24, 56),
      px('--key-hole', 'Hole', 0, 5, 0.25),
      ...recessFields(KEY, 'hole', 'Hole'),
      px('--key-wall', 'Wall', 0, 4, 0.25),
      ...shadowFields(KEY, { kind: 'number', min: 0, max: 10, step: 0.25 }),
      field(KEY, 'bevel', 'Edge bevel', { kind: 'number', min: 0, max: 8, step: 0.25 }),
      ...edgeFields(KEY),
      field(KEY, 'press', 'Pressed depth', { kind: 'number', min: 0, max: 6, step: 0.25 }),
      field(KEY, 'pressedShade', 'Pressed shade', fine(0.4)),
      field(KEY, 'heldDepth', 'Held depth', fine(3, 1)),
      px('--segment-gap', 'Segment gap', 0, 4, 0.25),
      px('--segment-inner-radius', 'Segment inner radius', 0, 8, 0.5),
    ],
  },
  {
    title: 'Slider',
    open: false,
    rows: [
      field(SLIDER, 'cap', 'Cap', COLOR),
      ...finishFields(SLIDER),
      field(SLIDER, 'wall', 'Wall', COLOR),
      field(SLIDER, 'line', 'Line', COLOR),
      px('--slider-slot-width', 'Slot width', 2, 14, 0.5),
      ...recessFields('kit.slider', 'slot', 'Slot'),
      px('--slider-cap-length', 'Cap length', 18, 64),
      px('--slider-cap-width', 'Cap width', 12, 44),
      px('--slider-cap-radius', 'Cap radius', 0, 12, 0.5),
      px('--slider-cap-wall', 'Wall', 0, 4, 0.25),
      ...shadowFields(SLIDER, { kind: 'number', min: 0, max: 12, step: 0.25 }),
      field(SLIDER, 'bevel', 'Edge bevel', { kind: 'number', min: 0, max: 8, step: 0.25 }),
      ...edgeFields(SLIDER),
      field(SLIDER, 'scoop', 'Scoop', fine(DEFAULT_STRENGTH_MAX)),
      field(SLIDER, 'ridges', 'Ridges', fine(DEFAULT_STRENGTH_MAX)),
      px('--slider-tick-length', 'Tick length', 2, 12, 0.5),
      px('--slider-tick-gap', 'Tick gap', 0, 12, 0.5),
      field(SLIDER, 'tickOpacity', 'Tick opacity', fine(1)),
      field(SLIDER, 'stripWidth', 'Strip width', { kind: 'number', min: 1, max: 4, step: 0.25 }),
    ],
  },
  {
    title: 'Selector',
    open: false,
    rows: [
      px('--selector-gap', 'Gap', 0, 16),
      px('--selector-popup-radius', 'Menu radius', 0, 20),
      px('--selector-item-height', 'Menu item height', 20, 40),
    ],
  },
  {
    title: 'Meter',
    open: false,
    rows: [
      field(METER, 'signal', 'Signal', COLOR),
      field(METER, 'peak', 'Peak', COLOR),
      px('--meter-segment-gap', 'Segment gap', 0, 5, 0.25),
      px('--meter-segment-thickness', 'Segment thickness', 1, 10, 0.5),
      px('--meter-segment-length', 'Segment length', 4, 20, 0.5),
      field(METER, 'offOpacity', 'Unlit opacity', fine(0.4)),
      px('--meter-padding', 'Padding', 1, 10, 0.5),
      constant('meter.segments', 'Segments', 6, 32, 1, 16),
      constant('meter.peakSegments', 'Peak segments', 0, 8, 1, 3),
    ],
  },
  {
    title: 'Screen',
    open: false,
    rows: [
      field(SCREEN, 'glass', 'Glass', COLOR),
      field(SCREEN, 'glassLit', 'Glass, lit', COLOR),
      color('--screen-ink-color', 'Ink'),
      px('--screen-radius', 'Radius', 0, 24, 0.5),
      px('--screen-bezel', 'Bezel', 0, 8, 0.25),
      ...recessFields('kit.screen', 'bezel', 'Bezel'),
      field(SCREEN, 'gloss', 'Gloss', fine(DEFAULT_STRENGTH_MAX)),
      strength('--screen-glow', 'Trace glow'),
      field(SCREEN, 'grid', 'Pixel grid', fine(1)),
    ],
  },
  {
    title: 'Layout',
    open: false,
    rows: [
      px('--demo-margin', 'Margin', 0, 80),
      px('--demo-gutter', 'Gutter', 16, 72),
      px('--demo-row-gap', 'Row gap', 8, 48),
      px('--demo-stack-gap', 'Stack gap', 8, 40),
      px('--demo-keyboard-height', 'Keyboard height', 80, 260),
      ...recessFields('kit.keyBay', 'recess', 'Key bay'),
    ],
  },
];

function number(name: string, label: string, min: number, max: number, step: number, unit: Unit = ''): NumberSpec {
  return { kind: 'number', name, label, min, max, step, unit };
}

function strength(name: string, label: string, max = DEFAULT_STRENGTH_MAX): NumberSpec {
  return number(name, label, 0, max, FINE_STEP);
}

function lightFields(light: 'key' | 'fill'): FieldSpec[] {
  return [
    field(RIG, `${light}.enabled`, 'On', { kind: 'switch' }),
    field(RIG, `${light}.intensity`, 'Intensity', INTENSITY),
    field(RIG, `${light}.angle`, 'Direction', { kind: 'angle' }),
    field(RIG, `${light}.elevation`, 'Height', ELEVATION),
    field(RIG, `${light}.size`, 'Size', LIGHT_SIZE),
    field(RIG, `${light}.distance`, 'Distance', DISTANCE),
    field(RIG, `${light}.falloff`, 'Falloff', FALLOFF),
    field(RIG, `${light}.color`, 'Color', COLOR),
  ];
}

function shadowFields(id: string, reach: FieldInput): FieldSpec[] {
  return [
    field(id, 'shadow.reach', 'Shadow reach', reach),
    field(id, 'shadow.strength', 'Shadow strength scale', fine(SHADOW_SCALE_MAX)),
    field(id, 'shadow.penumbra', 'Shadow penumbra scale', fine(SHADOW_SCALE_MAX)),
    field(id, 'shadow.contact', 'Contact shadow scale', fine(SHADOW_SCALE_MAX)),
  ];
}

function edgeFields(id: string): FieldSpec[] {
  return [
    field(id, 'edge.highlight', 'Edge highlight scale', fine(DEFAULT_STRENGTH_MAX)),
    field(id, 'edge.shadow', 'Edge shadow scale', fine(DEFAULT_STRENGTH_MAX)),
  ];
}

function finishFields(id: string): FieldSpec[] {
  return [field(id, 'roughness', 'Roughness', fine(1)), field(id, 'dome', 'Dome', fine(DOME_MAX))];
}

function recessFields(id: string, response: string, part: string): FieldSpec[] {
  return [
    field(id, `${response}.depth`, `${part} recess depth scale`, fine(RECESS_SCALE_MAX)),
    field(id, `${response}.highlight`, `${part} recess highlight scale`, fine(RECESS_SCALE_MAX)),
    field(id, `${response}.shadow`, `${part} recess shadow scale`, fine(RECESS_SCALE_MAX)),
    field(id, `${response}.softness`, `${part} recess softness scale`, fine(RECESS_SCALE_MAX)),
  ];
}

function px(name: string, label: string, min: number, max: number, step = 1): NumberSpec {
  return number(name, label, min, max, step, 'px');
}

function color(name: string, label: string): ColorSpec {
  return { kind: 'color', name, label };
}

function field(id: string, path: string, label: string, input: FieldInput): FieldSpec {
  return { kind: 'field', id, path: path.split('.'), label, input };
}

function fine(max: number, min = 0): FieldInput {
  return { kind: 'number', min, max, step: FINE_STEP };
}

function percent(max: number): FieldInput {
  return { kind: 'number', min: 0, max, step: FINE_STEP, scale: PERCENT, precision: 0, suffix: '%' };
}

function constant(id: string, label: string, min: number, max: number, step: number, fallback: number): ConstantSpec {
  return { kind: 'constant', id, label, min, max, step, fallback };
}
