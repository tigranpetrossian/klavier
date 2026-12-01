import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { IconButton, Tooltip } from '@/lib/tuner/ui';

type HeaderToggleProps = {
  label: string;
  pressed: boolean;
  onClick(event: MouseEvent<HTMLButtonElement>): void;
  children: ReactNode;
};

const PRESSED: CSSProperties = {
  backgroundColor: 'var(--figma-color-bg-selected)',
  '--color-icon': 'var(--figma-color-icon-brand)',
};

export function HeaderToggle({ label, pressed, onClick, children }: HeaderToggleProps) {
  return (
    <Tooltip content={label}>
      <IconButton
        aria-label={label}
        aria-pressed={pressed}
        size="small"
        style={pressed ? PRESSED : undefined}
        onClick={onClick}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}
