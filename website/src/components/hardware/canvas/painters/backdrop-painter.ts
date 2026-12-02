import type { KitTokens } from '../kit-tokens';
import type { LightField, LocalLight } from '../light-model';
import type { BackdropMaterial } from '../materials';
import type { BodyLayer, PaintOp, Shape } from '../paint-ops';
import { fill, lightsOn, lit, radial, stops, WHITE, withAlpha, type Finish } from './paint-helpers';

const PAGE_FINISH: Finish = { roughness: 1, dome: 0 };
const GLOW_SIZE = 0.85;
const GLOW_REACH: readonly [x: number, y: number] = [0.45, 0.55];
const GLOW_FADE = 0.75;

function paintBackdrop(
  box: Shape,
  light: LightField,
  material: BackdropMaterial,
  tokens: KitTokens,
  panel: Shape | null
): PaintOp[] {
  const layers: BodyLayer[] = [
    fill(box, lit(tokens.pageColor, PAGE_FINISH, box)),
    ...lightsOn(light, box).map((term) => glow(box, term, material.glow)),
  ];
  return [{ kind: 'body', layers, clip: null, covered: panel }];
}

function glow(box: Shape, term: LocalLight, amount: number): BodyLayer {
  const center: [number, number] = [
    box.x + box.width * (0.5 + term.toward[0] * GLOW_REACH[0]),
    box.y + box.height * (0.5 + term.toward[1] * GLOW_REACH[1]),
  ];
  const radius: [number, number] = [box.width * GLOW_SIZE, box.height * GLOW_SIZE];
  return fill(
    box,
    radial(center, radius, stops([0, withAlpha(WHITE, amount * term.weight)], [GLOW_FADE, withAlpha(WHITE, 0)]))
  );
}

export { paintBackdrop };
