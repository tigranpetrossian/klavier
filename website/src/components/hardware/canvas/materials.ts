import type { Grain, Mottle, Rings } from './paint-ops';
import type { Tween } from './part-motion';
import { tunable, type Color } from '@/lib/tuner/tunable';

type ShadowResponse = { strength: number; penumbra: number; reach: number };

type ContactShadow = { color: Color; distance: number; blur: number };

type EdgeResponse = { highlight: number; shadow: number };

type RecessResponse = { depth: number; highlight: number; shadow: number; softness: number };

type BackdropMaterial = { glow: number };

type SurfaceEdge = { width: number; highlight: number; ambient: number; fade: { start: number; end: number } };

type SurfaceMaterial = {
  color: Color;
  roughness: number;
  metal: number;
  grain: Grain;
  mottle: Mottle;
  vignette: number;
  edge: SurfaceEdge;
  shadow: ShadowResponse;
  contact: ContactShadow;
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

type RuleMaterial = { recess: RecessResponse };

type KeyBayWall = { reach: number; cast: number; edge: number; edgeBlur: number };

type KeyBayMaterial = { recess: RecessResponse; wall: KeyBayWall };

type KeyMaterial = {
  cap: Color;
  wall: Color;
  roughness: number;
  dome: number;
  shadow: ShadowResponse;
  contact: ContactShadow;
  edge: EdgeResponse;
  bevel: number;
  press: number;
  pressedShade: number;
  heldDepth: number;
  hole: RecessResponse;
  pressMotion: Tween;
};

type KnobPointer = { color: Color; length: number; width: number; inset: number };

type KnobScale = { gap: number; arcWidth: number; dotSize: number; printed: number };

type KnobBrush = { light: number; dark: number; spread: number };

type KnobMaterial = {
  cap: Color;
  wall: Color;
  roughness: number;
  dome: number;
  holeSize: number;
  shadow: ShadowResponse;
  contact: ContactShadow;
  edge: EdgeResponse;
  wallShade: number;
  bevel: number;
  brush: KnobBrush;
  rings: Rings;
  grain: Grain;
  pointer: KnobPointer;
  scale: KnobScale;
  hole: RecessResponse;
  arc: RecessResponse;
};

type SliderMaterial = {
  cap: Color;
  wall: Color;
  line: Color;
  roughness: number;
  dome: number;
  shadow: ShadowResponse;
  contact: ContactShadow;
  edge: EdgeResponse;
  bevel: number;
  scoop: number;
  ridges: number;
  tickOpacity: number;
  stripWidth: number;
  slot: RecessResponse;
  meterMotion: Tween;
};

type ScreenMaterial = {
  glass: Color;
  glassLit: Color;
  gloss: number;
  grid: number;
  bezel: RecessResponse;
  reach: number;
};

type SelectorMaterial = { menuContact: ContactShadow };

type MeterMaterial = { signal: Color; peak: Color; offOpacity: number; releaseMotion: Tween };

type LampMaterial = { housing: Color; fadeMotion: Tween };

type KitMaterials = {
  readonly backdrop: BackdropMaterial;
  readonly surface: SurfaceMaterial;
  readonly recess: RecessMaterial;
  readonly rule: RuleMaterial;
  readonly keyBay: KeyBayMaterial;
  readonly key: KeyMaterial;
  readonly knob: KnobMaterial;
  readonly slider: SliderMaterial;
  readonly selector: SelectorMaterial;
  readonly screen: ScreenMaterial;
  readonly meter: MeterMaterial;
  readonly lamp: LampMaterial;
};

const BACKDROP_MATERIAL = tunable<BackdropMaterial>('kit.backdrop', { glow: 0.3 });

const SURFACE_MATERIAL = tunable<SurfaceMaterial>('kit.surface', {
  color: '#81847b',
  roughness: 0.55,
  metal: 0.3,
  grain: { size: 0.55, relief: 0.023, tone: 0.07 },
  mottle: { size: 160, amount: 0.015 },
  vignette: 1,
  edge: { width: 1, highlight: 1, ambient: 0.65, fade: { start: 0.24, end: 0.71 } },
  shadow: { strength: 1, penumbra: 1, reach: 1 },
  contact: { color: '#0000003d', distance: 3.5, blur: 14.5 },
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
  recess: { depth: 0.46, highlight: 0.8, shadow: 0, softness: 0 },
});

const KEY_BAY_MATERIAL = tunable<KeyBayMaterial>('kit.keyBay', {
  recess: { depth: 1.3, highlight: 1.3, shadow: 1.3, softness: 1 },
  wall: { reach: 5, cast: 1.6, edge: 1.6, edgeBlur: 1 },
});

const KEY_MATERIAL = tunable<KeyMaterial>('kit.key', {
  cap: '#c7bfbe',
  wall: '#6f6b65',
  roughness: 1,
  dome: 0.13,
  shadow: { strength: 0.5, penumbra: 1, reach: 0.75 },
  contact: { color: '#34363299', distance: 0.4, blur: 0.6 },
  edge: { highlight: 1, shadow: 1 },
  bevel: 0.5,
  press: 2,
  pressedShade: 0.1,
  heldDepth: 1.6,
  hole: { depth: 1, highlight: 0.6, shadow: 1, softness: 0.2 },
  pressMotion: { duration: 90, easing: [0, 0, 0.58, 1] },
});

const KNOB_MATERIAL = tunable<KnobMaterial>('kit.knob', {
  cap: '#b5aeab',
  wall: '#625e58',
  roughness: 1,
  dome: 0.12,
  holeSize: 0.02,
  shadow: { strength: 1.53, penumbra: 1.05, reach: 0.05 },
  contact: { color: '#34363299', distance: 0.3, blur: 0.5 },
  edge: { highlight: 1, shadow: 1 },
  wallShade: 0.72,
  bevel: 0.5,
  brush: { light: 0.95, dark: 1.35, spread: 1 },
  rings: { spacing: 1, width: 1.5, depth: 0.08 },
  grain: { size: 0.35, relief: 0.026, tone: 0.055 },
  pointer: { color: '#f6f5f0', length: 0.19, width: 0.024, inset: 0.09 },
  scale: { gap: 9, arcWidth: 2, dotSize: 2.5, printed: 0.5 },
  hole: { depth: 1.15, highlight: 0.2, shadow: 1.15, softness: 1 },
  arc: { depth: 0.75, highlight: 0.55, shadow: 0.92, softness: 1 },
});

const SLIDER_MATERIAL = tunable<SliderMaterial>('kit.slider', {
  cap: '#c3bcb9',
  wall: '#6f6b65',
  line: '#d1d1d1',
  roughness: 1,
  dome: 0,
  shadow: { strength: 0.3, penumbra: 1, reach: 3 },
  contact: { color: '#34363299', distance: 0.4, blur: 0.6 },
  edge: { highlight: 1, shadow: 0.9 },
  bevel: 1.75,
  scoop: 1.58,
  ridges: 0.7,
  tickOpacity: 0.75,
  stripWidth: 2,
  slot: { depth: 1, highlight: 1, shadow: 1, softness: 1 },
  meterMotion: { duration: 60, easing: [0, 0, 1, 1] },
});

const SELECTOR_MATERIAL = tunable<SelectorMaterial>('kit.selector', {
  menuContact: { color: '#00000066', distance: 3, blur: 4 },
});

const SCREEN_MATERIAL = tunable<ScreenMaterial>('kit.screen', {
  glass: '#111411',
  glassLit: '#4b4f48',
  gloss: 0.26,
  grid: 0.22,
  bezel: { depth: 1.3, highlight: 1.3, shadow: 1.3, softness: 1 },
  reach: 4,
});

const METER_MATERIAL = tunable<MeterMaterial>('kit.meter', {
  signal: '#e3ecd4',
  peak: 'oklch(0.7301 0.1728 43.29)',
  offOpacity: 0.1,
  releaseMotion: { duration: 90, easing: [0, 0, 1, 1] },
});

const LAMP_MATERIAL = tunable<LampMaterial>('kit.lamp', {
  housing: '#636a6a',
  fadeMotion: { duration: 140, easing: [0, 0, 0.58, 1] },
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
    selector: SELECTOR_MATERIAL,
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
  SELECTOR_MATERIAL,
  SLIDER_MATERIAL,
  SURFACE_MATERIAL,
};
export type {
  BackdropMaterial,
  ContactShadow,
  EdgeResponse,
  KeyBayMaterial,
  KeyMaterial,
  KitMaterials,
  KnobBrush,
  KnobMaterial,
  KnobPointer,
  KnobScale,
  LampMaterial,
  MeterMaterial,
  RecessMaterial,
  RecessResponse,
  RuleMaterial,
  ScreenMaterial,
  SelectorMaterial,
  ShadowResponse,
  SliderMaterial,
  SurfaceEdge,
  SurfaceMaterial,
};
