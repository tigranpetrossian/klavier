import type { LightField } from '../light-model';
import type { SurfaceMaterial } from '../materials';
import type { BodyLayer, Paint, PaintOp, ShadowLayer, Shape } from '../paint-ops';
import { BLACK, dropShadows, fill, inset, lightsOn, rgbOf, shadow, withAlpha, type Drop } from './paint-helpers';

const VIGNETTE_BLUR = 70;
const VIGNETTE_ALPHA = 0.16;
const CAST_DROPS: readonly Drop[] = [
  { distance: 24, blur: 36, alpha: 0.4 },
  { distance: 60, blur: 110, alpha: 0.45 },
];

function paintSurface(box: Shape, light: LightField, material: SurfaceMaterial): PaintOp[] {
  const lights = lightsOn(light, box);
  const outer: ShadowLayer[] = dropShadows(CAST_DROPS, lights, light, {
    height: material.shadow.reach,
    response: material.shadow,
    contact: material.contact,
    spread: 0,
    color: BLACK,
  });
  const vignette = withAlpha(light.shadow.color, VIGNETTE_ALPHA * material.vignette * light.shadow.occlusion);
  const layers: BodyLayer[] = [
    fill(box, surfacePaint(box, material)),
    inset(box, shadow([0, 0], VIGNETTE_BLUR, 0, vignette)),
  ];
  return [
    { kind: 'shadow', shape: box, layers: outer, clipOut: false, clip: null, covered: box },
    { kind: 'body', layers, clip: null, covered: null },
  ];
}

function surfacePaint(box: Shape, material: SurfaceMaterial): Paint {
  return {
    kind: 'lit',
    albedo: [...rgbOf(material.color), 1],
    roughness: material.roughness,
    metal: material.metal,
    dome: 0,
    height: 0,
    frame: box,
    texture: { grain: material.grain, mottle: material.mottle },
  };
}

export { paintSurface };
