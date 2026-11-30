import type { CssBox, KitTokens, Rgb } from '../kit-tokens';
import { stageOf, surfaceColor, type LightField, type Point, type Stage } from '../light-model';
import type { KitMaterials, RecessResponse } from '../materials';
import type { PaintOp, Shape } from '../paint-ops';
import type { MeasuredPart } from '../canvas-registry';
import type { Tween } from '../part-motion';
import { paintBackdrop } from './backdrop-painter';
import { paintGlass } from './glass-painter';
import { paintKey } from './key-painter';
import { paintKnob } from './knob-painter';
import { paintLamp } from './lamp-painter';
import { paintSegment } from './meter-painter';
import { lightsOn, rgbOf } from './paint-helpers';
import { paintRecess, type Recess, type RecessBody } from './recess-painter';
import { paintSegmented } from './segmented-painter';
import { paintStrips, paintThumb, paintTick } from './slider-painter';
import { paintSurface } from './surface-painter';

const FLAT_FLOOR: RecessBody = { floor: 'flat', reach: null };
const SLOT_FLOOR: RecessBody = { floor: 'gradient', reach: 1 };
const BEZEL_FLOOR: RecessBody = { floor: 'gradient', reach: null };
const INSTANT: Tween = { duration: 0, easing: [0, 0, 1, 1] };

type CanvasScene = {
  readonly light: LightField;
  readonly materials: KitMaterials;
  readonly tokens: KitTokens;
  readonly motion: ReadonlyMap<number, number>;
};

type MotionGoal = { readonly target: number; readonly tween: Tween };

type PartTree = ReadonlyMap<number | null, readonly MeasuredPart[]>;

type Painting = { readonly scene: CanvasScene; readonly tree: PartTree; readonly panel: Shape | null };

function paintParts(parts: readonly MeasuredPart[], scene: CanvasScene): PaintOp[] {
  const painting: Painting = { scene, tree: partTree(parts), panel: panelOf(parts) };
  return (painting.tree.get(null) ?? []).flatMap((measured) => paintTree(measured, painting));
}

function motionGoal(measured: MeasuredPart, materials: KitMaterials): MotionGoal | null {
  const { part } = measured;
  if (part.kind === 'key') return { target: keyDepth(measured, materials), tween: materials.key.pressMotion };
  if (part.kind === 'lamp') return { target: part.on ? 1 : 0, tween: materials.lamp.fadeMotion };
  if (part.kind === 'meter-segment') {
    return { target: part.lit ? 1 : 0, tween: part.lit ? INSTANT : materials.meter.releaseMotion };
  }
  if (part.kind === 'slider-strips' && part.meter !== null) {
    return { target: part.meter, tween: materials.slider.meterMotion };
  }
  return null;
}

function paintTree(measured: MeasuredPart, painting: Painting): PaintOp[] {
  const { scene, tree } = painting;
  const children = tree.get(measured.id) ?? [];
  const { border } = measured.boxes;
  if (measured.part.kind === 'segmented') {
    const segmented = paintSegmented(border, scene.light, recessOf(scene, scene.materials.key.hole, border));
    const stacked = stackSegments(children, lightsOn(scene.light, border)[0].shade[0]);
    return [...segmented.under, ...stacked.flatMap((child) => paintTree(child, painting)), ...segmented.over];
  }
  return [...paintPart(measured, painting), ...children.flatMap((child) => paintTree(child, painting))];
}

function paintPart(measured: MeasuredPart, { scene, panel }: Painting): readonly PaintOp[] {
  const { part, boxes } = measured;
  const { border } = boxes;
  switch (part.kind) {
    case 'backdrop':
      return paintBackdrop(border, scene.light, scene.materials.backdrop, scene.tokens, panel);
    case 'surface':
      return paintSurface(border, scene.light, scene.materials.surface);
    case 'rule':
      return paintRecess(border, scene.light, recessOf(scene, scene.materials.rule.recess, border), FLAT_FLOOR);
    case 'key-bay':
      return paintRecess(border, scene.light, recessOf(scene, scene.materials.keyBay.recess, border), {
        floor: 'gradient',
        reach: scene.materials.keyBay.reach,
      });
    case 'slider-slot':
      return paintRecess(border, scene.light, recessOf(scene, scene.materials.slider.slot, border), SLOT_FLOOR);
    case 'screen':
      return paintRecess(border, scene.light, recessOf(scene, scene.materials.screen.bezel, border), BEZEL_FLOOR);
    case 'key':
      return paintKey(
        { boxes, face: faceFrame(measured) },
        scene.light,
        scene.materials.key,
        { material: scene.materials.recess, surface: panelColorAt(scene, border) },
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
        surface: panelColorAt(scene, border),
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

function faceFrame({ part, boxes }: MeasuredPart): CssBox {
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

function stageOfParts(parts: readonly MeasuredPart[]): Stage | null {
  const panel = panelOf(parts) ?? parts.find((measured) => measured.part.kind === 'backdrop')?.boxes.border;
  return panel === undefined ? null : stageOf(panel);
}

function panelOf(parts: readonly MeasuredPart[]): Shape | null {
  return parts.find((measured) => measured.part.kind === 'surface')?.boxes.border ?? null;
}

function recessOf(scene: CanvasScene, response: RecessResponse, box: CssBox): Recess {
  return { material: scene.materials.recess, response, surface: panelColorAt(scene, box) };
}

function panelColorAt(scene: CanvasScene, box: CssBox): Rgb {
  const { color, roughness } = scene.materials.surface;
  const anchor: Point = [box.x + box.width / 2, box.y + box.height / 2, 0];
  return surfaceColor(scene.light, rgbOf(color), roughness, anchor);
}

export { motionGoal, paintParts, panelOf, stageOfParts };
export type { CanvasScene, MotionGoal };
