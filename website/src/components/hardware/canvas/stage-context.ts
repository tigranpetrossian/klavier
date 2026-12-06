'use client';

import { createContext } from 'react';
import type { CssBox } from './kit-tokens';

type StageSource = {
  readonly locate: () => CssBox | null;
  readonly subscribe: (listener: () => void) => () => void;
};

const StageContext = createContext<StageSource | null>(null);

export { StageContext };
export type { StageSource };
