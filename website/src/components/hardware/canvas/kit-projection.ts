import { towardLight } from './light-model';
import { LIGHT_RIG, type LightRigSettings } from './light-rig';
import { readKitMaterials, type KitMaterials } from './materials';

type KitProjection = Readonly<Record<`--${string}`, string>>;

type KitSettings = { readonly rig: LightRigSettings; readonly materials: KitMaterials };

type ShadeProjection = { readonly '--shade-x': string; readonly '--shade-y': string };

const GLYPH_SHADOW_ALPHA = 0.14;
const GLYPH_HIGHLIGHT_ALPHA = 0.4;
const LAMP_CORE_SHARE = '40%';
const SHADE_DECIMALS = 6;

function projectKit({ rig, materials }: KitSettings): KitProjection {
  return {
    ...projectShade(rig.main.angle),
    '--glyph-shadow': `rgb(from ${rig.shadow.color} r g b / ${GLYPH_SHADOW_ALPHA * rig.shadow.strength})`,
    '--glyph-highlight': `rgb(from ${rig.main.color} r g b / ${GLYPH_HIGHLIGHT_ALPHA * rig.highlight})`,
    '--lamp-color': rig.lamp.color,
    '--lamp-core': `color-mix(in oklab, ${rig.lamp.color} ${LAMP_CORE_SHARE}, white)`,
    '--knob-hole': String(materials.knob.holeSize),
    '--flat-edge': rig.shadow.color,
    '--flat-surface': materials.surface.base,
    '--flat-recess': materials.recess.floor,
    '--flat-key': materials.key.cap,
    '--flat-knob': materials.knob.cap,
    '--flat-slider': materials.slider.cap,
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

function platformStable(trigResult: number): string {
  return trigResult.toFixed(SHADE_DECIMALS);
}

function readKitSettings(): KitSettings {
  return { rig: LIGHT_RIG, materials: readKitMaterials() };
}

export { projectKit, projectShade, readKitSettings };
export type { KitProjection, KitSettings };
