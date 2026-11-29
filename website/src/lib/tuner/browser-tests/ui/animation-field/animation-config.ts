import { tunable } from '@/lib/tuner/tunable';

type Motion =
  | { type: 'spring'; stiffness: number; damping: number; mass: number; delay: number }
  | { type: 'time'; duration: number; bounce: number; delay: number }
  | { type: 'easing'; duration: number; bezier: [number, number, number, number]; delay: number };

export const ENTER = tunable<Motion>('ui.enter', { type: 'spring', stiffness: 112, damping: 24, mass: 1, delay: 0 });
export const QUICK = tunable<Motion>('ui.quick', { type: 'time', duration: 100, bounce: 0.3, delay: 0 });
export const BLINK = tunable<Motion>('ui.blink', { type: 'easing', duration: 50, bezier: [0, 0, 1, 1], delay: 0 });
export const POP = tunable('ui.pop', { duration: 300, easing: 'ease-out', delay: 0, fill: 'both' });
export const SETTLE = tunable('ui.settle', { tension: 170, friction: 26 });
