import { parseColor, type CssBox, type Rgb } from './kit-tokens';
import { lightField, lightsAt, stageOf, surfaceColor, towardLight, type LightField, type Point } from './light-model';
import { LIGHT_RIG, type LightRigSettings } from './light-rig';
import { readKitMaterials, type KitMaterials } from './materials';

type KitProjection = Readonly<Record<`--${string}`, string>>;

type KitSettings = { readonly rig: LightRigSettings; readonly materials: KitMaterials };

type ShadeProjection = { readonly '--shade-x': string; readonly '--shade-y': string };

const GLYPH_SHADOW_ALPHA = 0.14;
const GLYPH_HIGHLIGHT_ALPHA = 0.4;
const LAMP_CORE_SHARE = '40%';
const SHADE_DECIMALS = 6;
const ALPHA_DECIMALS = 4;
const HEX_DIGITS = 2;
const CHANNEL_LEVELS = 255;
const UNIT_PANEL: CssBox = { x: -Math.SQRT1_2, y: -Math.SQRT1_2, width: Math.SQRT2, height: Math.SQRT2 };
const PANEL_CENTER: Point = [0, 0, 0];

function projectKit({ rig, materials }: KitSettings): KitProjection {
  const field = lightField(rig, stageOf(UNIT_PANEL));
  const key = field === null ? null : lightsAt(field, PANEL_CENTER)[0];
  const lit = (color: string, gloss: number) => litColor(field, color, gloss);
  return {
    ...projectShade(rig.key.angle),
    '--glyph-shadow': `rgb(from ${rig.shadow.color} r g b / ${alpha(GLYPH_SHADOW_ALPHA * rig.shadow.strength * (key?.darkness ?? 1))})`,
    '--glyph-highlight': `rgb(from ${rig.key.color} r g b / ${alpha(GLYPH_HIGHLIGHT_ALPHA * rig.highlight * (key?.gloss ?? 1))})`,
    '--lamp-color': rig.lamp.color,
    '--lamp-core': `color-mix(in oklab, ${rig.lamp.color} ${LAMP_CORE_SHARE}, white)`,
    '--knob-hole': String(materials.knob.holeSize),
    '--flat-edge': rig.shadow.color,
    '--flat-surface': lit(materials.surface.color, materials.surface.gloss),
    '--flat-recess': materials.recess.floor,
    '--flat-key': lit(materials.key.cap, materials.key.gloss),
    '--flat-knob': lit(materials.knob.cap, materials.knob.gloss),
    '--flat-slider': lit(materials.slider.cap, materials.slider.gloss),
    '--flat-screen': materials.screen.glass,
    '--flat-lamp': materials.lamp.housing,
    '--flat-meter-signal': materials.meter.signal,
    '--flat-meter-peak': materials.meter.peak,
  };
}

function projectShade(angle: number): ShadeProjection {
  const [x, y] = towardLight(angle);
  return { '--shade-x': platformStable(-x), '--shade-y': platformStable(-y) };
}

function readKitSettings(): KitSettings {
  return { rig: LIGHT_RIG, materials: readKitMaterials() };
}

function litColor(field: LightField | null, color: string, gloss: number): string {
  const albedo = parseColor(color);
  if (field === null || albedo === null) return color;
  return hex(surfaceColor(field, [albedo[0], albedo[1], albedo[2]], gloss, PANEL_CENTER));
}

function hex(color: Rgb): string {
  return `#${color.map(hexByte).join('')}`;
}

function hexByte(channel: number): string {
  return Math.round(channel * CHANNEL_LEVELS)
    .toString(16)
    .padStart(HEX_DIGITS, '0');
}

function alpha(value: number): string {
  return value.toFixed(ALPHA_DECIMALS);
}

function platformStable(trigResult: number): string {
  return trigResult.toFixed(SHADE_DECIMALS);
}

export { projectKit, projectShade, readKitSettings };
export type { KitProjection, KitSettings };
