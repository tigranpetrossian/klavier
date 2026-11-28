import { tunable, type Color } from '@/lib/tuner/tunable';

type DirectionalLight = { angle: number; elevation: number; intensity: number; color: Color };

type KeyLight = { enabled: boolean; angle: number; elevation: number; intensity: number; color: Color };

type AmbientLight = { intensity: number; color: Color; occlusion: number };

type ShadowTint = { color: Color; strength: number };

type LampLight = { color: Color; glow: number; idleTint: number };

type LightRigSettings = {
  main: DirectionalLight;
  key: KeyLight;
  ambient: AmbientLight;
  shadow: ShadowTint;
  highlight: number;
  sheen: number;
  lamp: LampLight;
};

type LightRig = {
  readonly lights: readonly [main: DirectionalLight, ...extra: DirectionalLight[]];
  readonly ambient: AmbientLight;
  readonly shadow: ShadowTint;
  readonly highlight: number;
  readonly sheen: number;
  readonly lamp: LampLight;
};

const LIGHT_RIG = tunable<LightRigSettings>('light.rig', {
  main: { angle: -55, elevation: 1, intensity: 1, color: '#f0f2ee' },
  key: { enabled: false, angle: 64, elevation: 0.6, intensity: 0.4, color: '#f0f2ee' },
  ambient: { intensity: 0, color: '#f0f2ee', occlusion: 0.3 },
  shadow: { color: '#343632', strength: 1 },
  highlight: 0.96,
  sheen: 0.6,
  lamp: { color: '#e76026', glow: 0.1, idleTint: 0.14 },
});

function resolveRig(settings: LightRigSettings): LightRig {
  const { main, key, ambient, shadow, highlight, sheen, lamp } = settings;
  return { lights: key.enabled ? [main, directional(key)] : [main], ambient, shadow, highlight, sheen, lamp };
}

function directional({ angle, elevation, intensity, color }: KeyLight): DirectionalLight {
  return { angle, elevation, intensity, color };
}

export { LIGHT_RIG, resolveRig };
export type { AmbientLight, DirectionalLight, KeyLight, LampLight, LightRig, LightRigSettings, ShadowTint };
