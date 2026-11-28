import type { CssBox, KitTokens } from '../kit-tokens';
import type { LightField } from '../light-model';
import type { KitMaterials, RecessResponse } from '../materials';
import type { PaintOp } from '../paint-ops';
import type { MeasuredPart } from '../canvas-registry';
import { paintBackdrop } from './backdrop-painter';
import { paintGlass } from './glass-painter';
import { paintKey } from './key-painter';
import { paintKnob } from './knob-painter';
import { paintLamp } from './lamp-painter';
import { paintSegment } from './meter-painter';
import { paintRecess, type Recess, type RecessBody } from './recess-painter';
import { paintSegmented } from './segmented-painter';
import { paintStrips, paintThumb, paintTick } from './slider-painter';
import { paintSurface } from './surface-painter';
import type { Animation } from '@/lib/tuner/animation';

const FLAT_FLOOR: RecessBody = { floor: 'flat', reach: null };
const SLOT_FLOOR: RecessBody = { floor: 'gradient', reach: 1 };
const BEZEL_FLOOR: RecessBody = { floor: 'gradient', reach: null };
const INSTANT: Animation = { type: 'easing', duration: 0, bezier: [0, 0, 1, 1], delay: 0 };

type CanvasScene = {
  readonly light: LightField;
  readonly materials: KitMaterials;
  readonly tokens: KitTokens;
  readonly motion: ReadonlyMap<number, number>;
};

type MotionGoal = { readonly target: number; readonly animation: Animation };

type PartTree = ReadonlyMap<number | null, readonly MeasuredPart[]>;

function paintParts(parts: readonly MeasuredPart[], scene: CanvasScene): PaintOp[] {
  const tree = partTree(parts);
  return (tree.get(null) ?? []).flatMap((measured) => paintTree(measured, tree, scene));
}

function motionGoal(measured: MeasuredPart, materials: KitMaterials): MotionGoal | null {
  const { part } = measured;
  if (part.kind === 'key') return { target: keyDepth(measured, materials), animation: materials.key.pressMotion };
  if (part.kind === 'lamp') return { target: part.on ? 1 : 0, animation: materials.lamp.fadeMotion };
  if (part.kind === 'meter-segment') {
    return { target: part.lit ? 1 : 0, animation: part.lit ? INSTANT : materials.meter.releaseMotion };
  }
  if (part.kind === 'slider-strips' && part.meter !== null) {
    return { target: part.meter, animation: materials.slider.meterMotion };
  }
  return null;
}

function paintTree(measured: MeasuredPart, tree: PartTree, scene: CanvasScene): PaintOp[] {
  const children = tree.get(measured.id) ?? [];
  if (measured.part.kind === 'segmented') {
    const segmented = paintSegmented(measured.boxes.border, scene.light, recessOf(scene, scene.materials.key.hole));
    const stacked = stackSegments(children, scene.light.terms[0].shade[0]);
    return [...segmented.under, ...stacked.flatMap((child) => paintTree(child, tree, scene)), ...segmented.over];
  }
  return [...paintPart(measured, scene), ...children.flatMap((child) => paintTree(child, tree, scene))];
}

function paintPart(measured: MeasuredPart, scene: CanvasScene): readonly PaintOp[] {
  const { part, boxes } = measured;
  switch (part.kind) {
    case 'backdrop':
      return paintBackdrop(boxes.border, scene.light, scene.materials.backdrop, scene.tokens);
    case 'surface':
      return paintSurface(boxes.border, scene.light, scene.materials.surface);
    case 'rule':
      return paintRecess(boxes.border, scene.light, recessOf(scene, scene.materials.rule.recess), FLAT_FLOOR);
    case 'key-bay':
      return paintRecess(boxes.border, scene.light, recessOf(scene, scene.materials.keyBay.recess), {
        floor: 'gradient',
        reach: scene.materials.keyBay.reach,
      });
    case 'slider-slot':
      return paintRecess(boxes.border, scene.light, recessOf(scene, scene.materials.slider.slot), SLOT_FLOOR);
    case 'screen':
      return paintRecess(boxes.border, scene.light, recessOf(scene, scene.materials.screen.bezel), BEZEL_FLOOR);
    case 'key':
      return paintKey(
        { boxes, sheen: sheenFrame(measured) },
        scene.light,
        scene.materials.key,
        { material: scene.materials.recess, surface: scene.materials.surface.base },
        {
          depth: scene.motion.get(measured.id) ?? keyDepth(measured, scene.materials),
          sunk: part.latched || measured.held,
        }
      );
    case 'knob':
      return paintKnob(boxes, part, {
        light: scene.light,
        material: scene.materials.knob,
        recess: scene.materials.recess,
        surface: scene.materials.surface.base,
        ink: scene.tokens.inkColor,
      });
    case 'glass':
      return paintGlass(boxes.border, scene.light, scene.materials.screen);
    case 'slider-thumb':
      return paintThumb(boxes, part.orientation, scene.light, scene.materials.slider);
    case 'slider-strips':
      return paintStrips(
        boxes.border,
        { ...part, meter: part.meter === null ? null : (scene.motion.get(measured.id) ?? part.meter) },
        scene.tokens.capLength,
        scene.light,
        scene.materials.slider
      );
    case 'slider-tick':
      return paintTick(boxes.marks, part.rank, scene.tokens.inkColor, scene.materials.slider);
    case 'meter-segment':
      return paintSegment(
        boxes.border,
        part.zone,
        scene.motion.get(measured.id) ?? (part.lit ? 1 : 0),
        scene.light,
        scene.materials.meter
      );
    case 'lamp':
      return paintLamp(
        boxes.border,
        scene.light,
        scene.materials.lamp,
        scene.motion.get(measured.id) ?? (part.on ? 1 : 0)
      );
    default:
      return [];
  }
}

function keyDepth(measured: MeasuredPart, materials: KitMaterials): number {
  if (measured.part.kind !== 'key') return 0;
  if (measured.held) return materials.key.heldDepth;
  return measured.part.latched ? 1 : 0;
}

function stackSegments(children: readonly MeasuredPart[], shadeX: number): MeasuredPart[] {
  return children.toSorted((first, second) => stackOf(first, shadeX) - stackOf(second, shadeX));
}

function stackOf({ part, held }: MeasuredPart, shadeX: number): number {
  if (part.kind !== 'key' || part.segment === null || part.latched || held) return 0;
  return part.segment.count + part.segment.index * Math.sign(shadeX);
}

function sheenFrame({ part, boxes }: MeasuredPart): CssBox {
  const { padding } = boxes;
  if (part.kind !== 'key' || part.segment === null) return padding;
  const { index, count } = part.segment;
  return { x: padding.x - padding.width * index, y: padding.y, width: padding.width * count, height: padding.height };
}

function partTree(parts: readonly MeasuredPart[]): PartTree {
  const tree = new Map<number | null, MeasuredPart[]>();
  for (const measured of parts) {
    const siblings = tree.get(measured.owner);
    if (siblings === undefined) tree.set(measured.owner, [measured]);
    else siblings.push(measured);
  }
  return tree;
}

function recessOf(scene: CanvasScene, response: RecessResponse): Recess {
  return { material: scene.materials.recess, response, surface: scene.materials.surface.base };
}

export { motionGoal, paintParts };
export type { CanvasScene, MotionGoal };
