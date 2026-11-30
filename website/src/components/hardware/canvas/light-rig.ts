import { tunable, type Color } from '@/lib/tuner/tunable';

type Light = {
  enabled: boolean;
  angle: number;
  elevation: number;
  distance: number;
  size: number;
  intensity: number;
  color: Color;
  falloff: number;
  shadow: number;
};

type AmbientLight = { intensity: number; color: Color };

type ShadowSettings = { color: Color; strength: number; penumbra: number; reach: number };

type ContactShadow = { strength: number; size: number };

type LampLight = { color: Color; glow: number; idleTint: number };

type LightRigSettings = {
  key: Light;
  fill: Light;
  ambient: AmbientLight;
  shadow: ShadowSettings;
  contact: ContactShadow;
  highlight: number;
  lamp: LampLight;
};

const LIGHT_RIG = tunable<LightRigSettings>('light.rig', {
  key: {
    enabled: true,
    angle: -55,
    elevation: 45,
    distance: 30,
    size: 1,
    intensity: 1.25,
    color: '#f0f2ee',
    falloff: 0,
    shadow: 1.2828,
  },
  fill: {
    enabled: false,
    angle: 64,
    elevation: 59,
    distance: 30,
    size: 1,
    intensity: 0.5,
    color: '#f0f2ee',
    falloff: 0,
    shadow: 1,
  },
  ambient: { intensity: 0.2, color: '#f0f2ee' },
  shadow: { color: '#343632', strength: 1, penumbra: 1, reach: 1 },
  contact: { strength: 1, size: 1 },
  highlight: 0.96,
  lamp: { color: '#e76026', glow: 0.1, idleTint: 0.14 },
});

export { LIGHT_RIG };
export type { AmbientLight, ContactShadow, LampLight, Light, LightRigSettings, ShadowSettings };
