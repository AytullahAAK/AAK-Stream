import {
  AAK_DARK_SURFACES,
  AAK_LIGHT_SURFACES,
  type AAKColorScheme,
} from './tokens';

export type SeedOption = {
  name: string;
  color: string;
};

export const DEFAULT_SEED = '#1F7A4C';
export const LEGACY_TERTIARY_BACKGROUND = AAK_DARK_SURFACES.medium;

type HexColor = `#${string}`;

export interface MatteHsl {
  h: number;
  s: number;
  l: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const hexToHsl = (hex: string): MatteHsl => {
  const clean = String(hex || '').trim().replace('#', '');
  const valid = /^[0-9a-f]{6}$/i.test(clean) ? clean : DEFAULT_SEED.slice(1);
  const r = parseInt(valid.slice(0, 2), 16) / 255;
  const g = parseInt(valid.slice(2, 4), 16) / 255;
  const b = parseInt(valid.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) {
    return {h: 150, s: 0.52, l: clamp(l, 0.30, 0.56)};
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return {
    h: Math.round(h * 60) % 360,
    s: clamp(s, 0.18, 0.68),
    l: clamp(l, 0.28, 0.58),
  };
};

/** Converts any H/S/L coordinate into a rich, non-neon Matte Material hex color. */
export const hslToMatteHex = (h: number, s: number, l: number): HexColor => {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0.18, 0.68);
  const light = clamp(l, 0.28, 0.58);

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase() as HexColor;
};

/** Normalizes any arbitrary hex input into a balanced Matte tone. */
export const enforceMatteHex = (hex: string): HexColor => {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    return DEFAULT_SEED;
  }
  const normalized = `#${clean.toUpperCase()}` as HexColor;
  const {h, s, l} = hexToHsl(normalized);
  if (s >= 0.18 && s <= 0.68 && l >= 0.28 && l <= 0.58) {
    return normalized;
  }
  return hslToMatteHex(h, s, l);
};

export const mixHex = (
  color: string,
  target: string,
  amount: number,
): HexColor => {
  const parse = (value: string) =>
    [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  const sourceRgb = parse(color);
  const targetRgb = parse(target);
  const mixed = sourceRgb.map((channel, index) =>
    Math.round(channel + (targetRgb[index] - channel) * amount),
  );
  return `#${mixed.map(channel => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase() as HexColor;
};

export const readableOnColor = (color: string): HexColor => {
  const [red, green, blue] = [1, 3, 5].map(index =>
    parseInt(color.slice(index, index + 2), 16),
  );
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  return luminance > 150 ? '#181A1F' : '#F4F2ED';
};

export const getAAKSurfaceRoles = (scheme: AAKColorScheme) => {
  const surfaces = scheme === 'light' ? AAK_LIGHT_SURFACES : AAK_DARK_SURFACES;
  return {
    background: surfaces.canvas,
    surface: surfaces.base,
    surfaceDim: surfaces.dim,
    surfaceContainerLowest: surfaces.lowest,
    surfaceContainerLow: surfaces.low,
    surfaceContainer: surfaces.medium,
    surfaceContainerHigh: surfaces.high,
    surfaceContainerHighest: surfaces.highest,
    surfaceBright: surfaces.bright,
    surfaceVariant: surfaces.variant,
    onBackground: surfaces.inkPrimary,
    onSurface: surfaces.inkPrimary,
    onSurfaceVariant: surfaces.inkSecondary,
    outline: surfaces.outline,
    outlineVariant: surfaces.outlineHairline,
  } as const;
};

export const AAK_SURFACE_ROLES = getAAKSurfaceRoles('dark');
export const LEGACY_NEUTRAL_SURFACE_ROLES = AAK_SURFACE_ROLES;

export const createCoherentAccentRoles = (
  seed: string,
  scheme: AAKColorScheme = 'dark',
) => {
  if (scheme === 'light') {
    const baseInk: HexColor =
      seed.toUpperCase() === '#FFFFFF' ? '#0E0D0B' : enforceMatteHex(seed);
    const primary = baseInk;
    return {
      primary,
      onPrimary: readableOnColor(primary),
      primaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.80),
      onPrimaryContainer: '#0E0D0B',
      inversePrimary: mixHex(primary, '#FAF7F1', 0.68),
      secondary: mixHex(primary, '#3A3631', 0.35),
      onSecondary: '#FAF7F1',
      secondaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.82),
      onSecondaryContainer: '#0E0D0B',
      tertiary: mixHex(primary, '#4F4942', 0.45),
      onTertiary: '#FAF7F1',
      tertiaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.80),
      onTertiaryContainer: '#0E0D0B',
      surfaceTint: primary,
      primaryFixed: mixHex(primary, '#FAF7F1', 0.82),
      primaryFixedDim: mixHex(primary, '#FAF7F1', 0.58),
      onPrimaryFixed: '#0E0D0B',
      onPrimaryFixedVariant: '#3A3631',
      secondaryFixed: mixHex(primary, '#FAF7F1', 0.82),
      secondaryFixedDim: mixHex(primary, '#FAF7F1', 0.58),
      onSecondaryFixed: '#0E0D0B',
      onSecondaryFixedVariant: '#3A3631',
      tertiaryFixed: mixHex(primary, '#FAF7F1', 0.82),
      tertiaryFixedDim: mixHex(primary, '#FAF7F1', 0.58),
      onTertiaryFixed: '#0E0D0B',
      onTertiaryFixedVariant: '#3A3631',
      ...getAAKSurfaceRoles('light'),
    } as const;
  }

  const matteSeed = enforceMatteHex(seed);
  const darkLum = (() => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(matteSeed.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000;
  })();
  const primary = (
    seed.toUpperCase() === '#FFFFFF'
      ? '#FFFFFF'
      : darkLum < 150
        ? mixHex(matteSeed, '#F4F2ED', 0.50)
        : matteSeed
  ) as HexColor;
  const primaryContainer = mixHex(primary, '#0F131C', 0.74);
  const fixed = mixHex(primary, '#FFFFFF', 0.78);
  const fixedDim = mixHex(primary, '#FFFFFF', 0.50);

  return {
    primary,
    onPrimary: readableOnColor(primary),
    primaryContainer,
    onPrimaryContainer: '#FFFFFF',
    inversePrimary: mixHex(primary, '#0F131C', 0.25),
    secondary: mixHex(primary, '#CDD5E4', 0.24),
    onSecondary: readableOnColor(mixHex(primary, '#CDD5E4', 0.24)),
    secondaryContainer: mixHex(primary, '#0F131C', 0.74),
    onSecondaryContainer: '#FFFFFF',
    tertiary: mixHex(primary, '#CDD5E4', 0.4),
    onTertiary: readableOnColor(mixHex(primary, '#CDD5E4', 0.4)),
    tertiaryContainer: mixHex(primary, '#0F131C', 0.76),
    onTertiaryContainer: '#FFFFFF',
    surfaceTint: primary,
    primaryFixed: fixed,
    primaryFixedDim: fixedDim,
    onPrimaryFixed: '#12151C',
    onPrimaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    secondaryFixed: fixed,
    secondaryFixedDim: fixedDim,
    onSecondaryFixed: '#12151C',
    onSecondaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    tertiaryFixed: fixed,
    tertiaryFixedDim: fixedDim,
    onTertiaryFixed: '#12151C',
    onTertiaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    ...getAAKSurfaceRoles('dark'),
  } as const;
};

/** Default Bold Matte Green seed option metadata. */
export const M3_SEEDS: SeedOption[] = [
  {name: 'Bold Green', color: DEFAULT_SEED},
];

export const isCuratedSeed = (color: string): boolean =>
  M3_SEEDS.some(seed => seed.color.toLowerCase() === color.toLowerCase());
