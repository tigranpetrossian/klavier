'use client';

import { createContext } from 'react';
import type { CssBox } from './kit-tokens';

type PanelSource = {
  readonly locate: () => CssBox | null;
  readonly subscribe: (listener: () => void) => () => void;
};

const PanelContext = createContext<PanelSource | null>(null);

export { PanelContext };
export type { PanelSource };
