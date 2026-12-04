import {
  converter,
  modeHsl,
  modeHwb,
  modeLab,
  modeLch,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeP3,
  modeRgb,
  parse,
  useMode as registerColorMode,
} from 'culori/fn';

type Rgb = readonly [red: number, green: number, blue: number];

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

type KitTokens = { readonly pageColor: Rgb; readonly inkColor: Rgb; readonly capLength: number };

type StyleSource = { getPropertyValue(name: string): string };

type CssBox = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

type CornerRadii = readonly [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];

const PAGE_COLOR_TOKEN = '--page-color';
const INK_COLOR_TOKEN = '--ink-color';
const CAP_LENGTH_TOKEN = '--slider-cap-length';
const FALLBACK_TOKENS: KitTokens = {
  pageColor: [0.092, 0.098, 0.087],
  inkColor: [0.936, 0.949, 0.917],
  capLength: 40,
};

registerColorMode(modeRgb);
registerColorMode(modeLrgb);
registerColorMode(modeHsl);
registerColorMode(modeHwb);
registerColorMode(modeLab);
registerColorMode(modeLch);
registerColorMode(modeOklab);
registerColorMode(modeOklch);
registerColorMode(modeP3);

const toP3 = converter('p3');

function parseColor(text: string): Rgba | null {
  const parsed = parse(text.trim());
  if (parsed === undefined) return null;
  const { r, g, b, alpha } = toP3(parsed);
  const channels = [r, g, b].map(clampUnit);
  if (channels.some((channel) => !Number.isFinite(channel))) return null;
  return [channels[0], channels[1], channels[2], clampUnit(alpha ?? 1)];
}

function readKitTokens(style: StyleSource, previous: KitTokens | null): KitTokens {
  const last = previous ?? FALLBACK_TOKENS;
  return {
    pageColor: readRgb(style, PAGE_COLOR_TOKEN) ?? last.pageColor,
    inkColor: readRgb(style, INK_COLOR_TOKEN) ?? last.inkColor,
    capLength: readLength(style, CAP_LENGTH_TOKEN) ?? last.capLength,
  };
}

function resolveRadius(text: string, box: CssBox): number {
  const [horizontal] = text.trim().split(/\s+/);
  if (horizontal === undefined) return 0;
  const value = Number.parseFloat(horizontal);
  if (!Number.isFinite(value)) return 0;
  return horizontal.endsWith('%') ? (value / 100) * Math.min(box.width, box.height) : value;
}

function fitRadii(radii: CornerRadii, box: CssBox): CornerRadii {
  const [topLeft, topRight, bottomRight, bottomLeft] = radii;
  const scale = Math.min(
    1,
    ratio(box.width, topLeft + topRight),
    ratio(box.width, bottomLeft + bottomRight),
    ratio(box.height, topLeft + bottomLeft),
    ratio(box.height, topRight + bottomRight)
  );
  return [topLeft * scale, topRight * scale, bottomRight * scale, bottomLeft * scale];
}

function snapBox(box: CssBox, dpr: number): CssBox {
  const left = Math.round(box.x * dpr);
  const top = Math.round(box.y * dpr);
  const right = Math.round((box.x + box.width) * dpr);
  const bottom = Math.round((box.y + box.height) * dpr);
  return { x: left / dpr, y: top / dpr, width: (right - left) / dpr, height: (bottom - top) / dpr };
}

function snapBorderWidth(width: number, dpr: number): number {
  if (width <= 0) return 0;
  return Math.max(1, Math.floor(width * dpr)) / dpr;
}

function readRgb(style: StyleSource, token: string): Rgb | null {
  const color = parseColor(style.getPropertyValue(token));
  return color === null ? null : [color[0], color[1], color[2]];
}

function readLength(style: StyleSource, token: string): number | null {
  const value = Number.parseFloat(style.getPropertyValue(token));
  return Number.isFinite(value) ? value : null;
}

function ratio(length: number, sum: number): number {
  return sum > 0 ? length / sum : 1;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export { fitRadii, parseColor, readKitTokens, resolveRadius, snapBorderWidth, snapBox };
export type { CornerRadii, CssBox, KitTokens, Rgb, Rgba, StyleSource };
