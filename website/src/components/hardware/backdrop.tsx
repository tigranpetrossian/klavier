import type { ComponentProps } from 'react';
import { classNames } from './class-names';
import { CanvasRoot } from './canvas/canvas-root';
import './backdrop.css';

function Backdrop({ className, ...props }: ComponentProps<'main'>) {
  return <CanvasRoot {...props} className={classNames('hw-Backdrop', className)} />;
}

export { Backdrop };
