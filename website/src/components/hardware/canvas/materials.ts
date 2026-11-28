import type { Animation } from '@/lib/tuner/animation';
import { tunable, type Color } from '@/lib/tuner/tunable';

type Response = { drop: number; shadow: number; highlight: number };

type RecessResponse = { depth: number; highlight: number; shadow: number; softness: number };

type Speckle = { amount: number; threshold: number; scale: number; offset: readonly [x: number, y: number] };

type Grain = {
  amount: number;
  size: number;
  mean: number;
  contrast: number;
  softness: number;
  stretch: number;
  seed: number;
  speckle: Speckle;
};

type BackdropMaterial = { glow: number; grain: Grain };

type SurfaceMaterial = {
  lit: Color;
  base: Color;
  shade: Color;
  edge: Color;
  thickness: number;
  chamfer: number;
  vignette: number;
  drop: number;
  grain: Grain;
};

type RecessMaterial = {
  floor: Color;
  deepFloor: Color;
  depth: number;
  highlight: number;
  shadow: number;
  edge: number;
  softness: number;
};

type RuleMaterial = { recess: RecessResponse; grain: Grain };

type KeyBayMaterial = { recess: RecessResponse; reach: number; grain: Grain };

type KeyMaterial = {
  cap: Color;
  wall: Color;
  response: Response;
  bevel: number;
  press: number;
  pressedShade: number;
  heldDepth: number;
  hole: RecessResponse;
  pressMotion: Animation;
  grain: Grain;
};

type KnobPointer = { color: Color; length: number; width: number; inset: number };

type KnobScale = { gap: number; arcWidth: number; dotSize: number; printed: number };

type KnobMaterial = {
  cap: Color;
  wall: Color;
  holeSize: number;
  response: Response;
  wallShade: number;
  bevel: number;
  brushed: number;
  streaks: number;
  pointer: KnobPointer;
  scale: KnobScale;
  hole: RecessResponse;
  arc: RecessResponse;
  grain: Grain;
};

type SliderMaterial = {
  cap: Color;
  wall: Color;
  line: Color;
  response: Response;
  bevel: number;
  scoop: number;
  ridges: number;
  tickOpacity: number;
  stripWidth: number;
  slot: RecessResponse;
  meterMotion: Animation;
  grain: Grain;
};

type ScreenMaterial = {
  glass: Color;
  glassLit: Color;
  gloss: number;
  grid: number;
  bezel: RecessResponse;
  reach: number;
  grain: Grain;
};

type MeterMaterial = { signal: Color; peak: Color; offOpacity: number; releaseMotion: Animation; grain: Grain };

type LampMaterial = { housing: Color; fadeMotion: Animation; grain: Grain };

type KitMaterials = {
  readonly backdrop: BackdropMaterial;
  readonly surface: SurfaceMaterial;
  readonly recess: RecessMaterial;
  readonly rule: RuleMaterial;
  readonly keyBay: KeyBayMaterial;
  readonly key: KeyMaterial;
  readonly knob: KnobMaterial;
  readonly slider: SliderMaterial;
  readonly screen: ScreenMaterial;
  readonly meter: MeterMaterial;
  readonly lamp: LampMaterial;
};

const BACKDROP_MATERIAL = tunable<BackdropMaterial>('kit.backdrop', {
  glow: 0.09,
  grain: {
    amount: 0.5,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const SURFACE_MATERIAL = tunable<SurfaceMaterial>('kit.surface', {
  lit: '#a5a9a3',
  base: '#818578',
  shade: '#81857f',
  edge: '#50534c',
  thickness: 3,
  chamfer: 1,
  vignette: 1,
  drop: 1,
  grain: {
    amount: 0.5,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0.14, threshold: 0.593, scale: 1.9, offset: [173, 91] },
  },
});

const RECESS_MATERIAL = tunable<RecessMaterial>('kit.recess', {
  floor: '#2b2e2a',
  deepFloor: '#181a17',
  depth: 0.8,
  highlight: 0.28,
  shadow: 0.3,
  edge: 1,
  softness: 0.5,
});

const RULE_MATERIAL = tunable<RuleMaterial>('kit.rule', {
  recess: { depth: 0.46, highlight: 1.07, shadow: 0, softness: 0 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const KEY_BAY_MATERIAL = tunable<KeyBayMaterial>('kit.keyBay', {
  recess: { depth: 1.3, highlight: 1.3, shadow: 1.3, softness: 1 },
  reach: 2,
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const KEY_MATERIAL = tunable<KeyMaterial>('kit.key', {
  cap: '#cbc4c0',
  wall: '#6f6b65',
  response: { drop: 1.5, shadow: 1, highlight: 1 },
  bevel: 0.5,
  press: 2,
  pressedShade: 0.1,
  heldDepth: 1.6,
  hole: { depth: 1, highlight: 0.6, shadow: 1, softness: 0.2 },
  pressMotion: { type: 'easing', duration: 90, bezier: [0, 0, 0.58, 1], delay: 0 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const KNOB_MATERIAL = tunable<KnobMaterial>('kit.knob', {
  cap: '#bab4af',
  wall: '#625e58',
  holeSize: 0.02,
  response: { drop: 0.215, shadow: 1, highlight: 1 },
  wallShade: 0.6,
  bevel: 0.5,
  brushed: 1.2,
  streaks: 0,
  pointer: { color: '#f6f5f0', length: 0.19, width: 0.024, inset: 0.09 },
  scale: { gap: 9, arcWidth: 2, dotSize: 2.5, printed: 0.5 },
  hole: { depth: 1.15, highlight: 0.45, shadow: 1.15, softness: 1 },
  arc: { depth: 0.75, highlight: 0.55, shadow: 0.92, softness: 1 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const SLIDER_MATERIAL = tunable<SliderMaterial>('kit.slider', {
  cap: '#c1bcb6',
  wall: '#6f6b65',
  line: '#b8b8b8',
  response: { drop: 5, shadow: 1, highlight: 1 },
  bevel: 2,
  scoop: 1,
  ridges: 0.7,
  tickOpacity: 0.75,
  stripWidth: 2,
  slot: { depth: 1, highlight: 1, shadow: 1, softness: 1 },
  meterMotion: { type: 'easing', duration: 60, bezier: [0, 0, 1, 1], delay: 0 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const SCREEN_MATERIAL = tunable<ScreenMaterial>('kit.screen', {
  glass: '#111411',
  glassLit: '#222822',
  gloss: 0.7,
  grid: 0.22,
  bezel: { depth: 1.3, highlight: 1.3, shadow: 1.3, softness: 1 },
  reach: 4,
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const METER_MATERIAL = tunable<MeterMaterial>('kit.meter', {
  signal: '#e3ecd4',
  peak: '#ee895e',
  offOpacity: 0.1,
  releaseMotion: { type: 'easing', duration: 90, bezier: [0, 0, 1, 1], delay: 0 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

const LAMP_MATERIAL = tunable<LampMaterial>('kit.lamp', {
  housing: '#636a6a',
  fadeMotion: { type: 'easing', duration: 140, bezier: [0, 0, 0.58, 1], delay: 0 },
  grain: {
    amount: 0,
    size: 512,
    mean: 0.536,
    contrast: 0.0265,
    softness: 0.35,
    stretch: 1.14,
    seed: 1,
    speckle: { amount: 0, threshold: 0.588, scale: 1.9, offset: [173, 91] },
  },
});

function readKitMaterials(): KitMaterials {
  return {
    backdrop: BACKDROP_MATERIAL,
    surface: SURFACE_MATERIAL,
    recess: RECESS_MATERIAL,
    rule: RULE_MATERIAL,
    keyBay: KEY_BAY_MATERIAL,
    key: KEY_MATERIAL,
    knob: KNOB_MATERIAL,
    slider: SLIDER_MATERIAL,
    screen: SCREEN_MATERIAL,
    meter: METER_MATERIAL,
    lamp: LAMP_MATERIAL,
  };
}

export {
  BACKDROP_MATERIAL,
  KEY_BAY_MATERIAL,
  KEY_MATERIAL,
  KNOB_MATERIAL,
  LAMP_MATERIAL,
  METER_MATERIAL,
  readKitMaterials,
  RECESS_MATERIAL,
  RULE_MATERIAL,
  SCREEN_MATERIAL,
  SLIDER_MATERIAL,
  SURFACE_MATERIAL,
};
export type {
  BackdropMaterial,
  Grain,
  KeyBayMaterial,
  KeyMaterial,
  KitMaterials,
  KnobMaterial,
  KnobPointer,
  KnobScale,
  LampMaterial,
  MeterMaterial,
  RecessMaterial,
  RecessResponse,
  Response,
  RuleMaterial,
  ScreenMaterial,
  SliderMaterial,
  Speckle,
  SurfaceMaterial,
};
