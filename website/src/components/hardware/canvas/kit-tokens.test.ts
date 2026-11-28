import { describe, expect, it } from 'vitest';
import { fitRadii, parseColor, readKitTokens, resolveRadius, snapBox } from './kit-tokens';

describe('parseColor', () => {
  it('reads the color formats the tuner writes', () => {
    expect(parseColor('#171916')).toEqual([23 / 255, 25 / 255, 22 / 255, 1]);
    expect(parseColor('rgb(23 25 22 / 0.5)')).toEqual([23 / 255, 25 / 255, 22 / 255, 0.5]);
    expect(
      parseColor('oklch(0.5 0 0)')
        ?.slice(0, 3)
        .map((channel) => Math.round(channel * 255))
    ).toEqual([99, 99, 99]);
  });

  it('returns null for text that is not a color', () => {
    expect(parseColor('')).toBeNull();
    expect(parseColor('var(--missing)')).toBeNull();
  });
});

describe('readKitTokens', () => {
  it('reads the page color and keeps the last valid value when it breaks', () => {
    const first = readKitTokens(style({ '--page-color': ' #808080' }), null);
    expect(first.pageColor).toEqual([128 / 255, 128 / 255, 128 / 255]);
    expect(readKitTokens(style({ '--page-color': 'nonsense' }), first)).toEqual(first);
  });
});

describe('box geometry', () => {
  const box = { x: 0, y: 0, width: 40, height: 6 };

  it('resolves percentages against the shorter side', () => {
    expect(resolveRadius('50%', box)).toBe(3);
    expect(resolveRadius('7px', box)).toBe(7);
    expect(resolveRadius('10px 20px', box)).toBe(10);
  });

  it('scales overlapping radii down the way CSS does', () => {
    expect(fitRadii([999, 999, 999, 999], box)).toEqual([3, 3, 3, 3]);
    expect(fitRadii([2, 2, 2, 2], box)).toEqual([2, 2, 2, 2]);
  });

  it('snaps edges to device pixels', () => {
    expect(snapBox({ x: 10.3, y: 4.74, width: 20.4, height: 1 }, 2)).toEqual({ x: 10.5, y: 4.5, width: 20, height: 1 });
  });
});

function style(values: Record<string, string>) {
  return { getPropertyValue: (name: string) => values[name] ?? '' };
}
