import { tunable, type Color } from '@/lib/tuner/tunable';

type Light = {
  enabled: boolean;
  intensity: number;
  angle: number;
  elevation: number;
  size: number;
  distance: number;
  falloff: number;
  color: Color;
};

type AmbientLight = { intensity: number; color: Color };

type ShadowSettings = { color: Color; depth: number; occlusion: number };

type LampLight = { color: Color; glow: number; idleTint: number };

type LightRigSettings = {
  exposure: number;
  highlights: number;
  shadows: number;
  key: Light;
  fill: Light;
  ambient: AmbientLight;
  shadow: ShadowSettings;
  lamp: LampLight;
};

const LIGHT_RIG = tunable<LightRigSettings>('light.rig', {
  exposure: 0,
  highlights: 1.62,
  shadows: 1.28,
  key: {
    enabled: true,
    intensity: 3.3,
    angle: -33,
    elevation: 20,
    size: 13.9,
    distance: 34,
    falloff: 1.8,
    color: '#f0f2ee',
  },
  fill: {
    enabled: false,
    intensity: 0.4,
    angle: 64,
    elevation: 73,
    size: 40,
    distance: 20,
    falloff: 0.2,
    color: '#f0f2ee',
  },
  ambient: { intensity: 0.4, color: '#f0f2ee' },
  shadow: { color: '#343632', depth: 1, occlusion: 1 },
  lamp: { color: 'oklch(0.6528 0.225 40.99)', glow: 0.1, idleTint: 0.14 },
});

export { LIGHT_RIG };
export type { AmbientLight, LampLight, Light, LightRigSettings, ShadowSettings };
