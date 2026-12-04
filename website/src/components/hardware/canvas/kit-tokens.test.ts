import { describe, expect, it } from 'vitest';
import { fitRadii, parseColor, readKitTokens, resolveRadius, snapBox } from './kit-tokens';

const SRGB_RED_IN_DISPLAY_P3 = [0.91749, 0.20029, 0.13856];
const GREY_LEVELS = Array.from({ length: 256 }, (_, level) => level);

describe('parseColor', () => {
  it('reads the color formats the tuner writes as Display P3 channels', () => {
    expect(parseColor('#ff0000')).toEqual([...near(SRGB_RED_IN_DISPLAY_P3, 5), 1]);
    expect(parseColor('rgb(255 0 0 / 0.5)')).toEqual([...near(SRGB_RED_IN_DISPLAY_P3, 5), 0.5]);
    expect(
      parseColor('oklch(0.5 0 0)')
        ?.slice(0, 3)
        .map((channel) => Math.round(channel * 255))
    ).toEqual([99, 99, 99]);
  });

  it('reads a Display P3 color without clipping it to sRGB', () => {
    expect(parseColor('color(display-p3 1 0 0)')).toEqual([1, 0, 0, 1]);
  });

  it('keeps every grey on the channels it has in sRGB', () => {
    for (const level of GREY_LEVELS) {
      const grey = level / 255;
      const hex = level.toString(16).padStart(2, '0');
      expect(parseColor(`#${hex.repeat(3)}`)).toEqual([...near([grey, grey, grey], 12), 1]);
    }
  });

  it('returns null for text that is not a color', () => {
    expect(parseColor('')).toBeNull();
    expect(parseColor('var(--missing)')).toBeNull();
  });
});

describe('readKitTokens', () => {
  it('reads the page color and keeps the last valid value when it breaks', () => {
    const first = readKitTokens(style({ '--page-color': ' #808080' }), null);
    expect(first.pageColor).toEqual(near([128 / 255, 128 / 255, 128 / 255], 12));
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

function near(channels: readonly number[], digits: number) {
  return channels.map((channel) => expect.closeTo(channel, digits));
}
