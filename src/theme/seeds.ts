import {
  AAK_DARK_SURFACES,
  AAK_LIGHT_SURFACES,
  type AAKColorScheme,
} from './tokens';

export type SeedOption = {
  name: string;
  color: string;
};

export const DEFAULT_SEED = '#FFFFFF';
export const LEGACY_TERTIARY_BACKGROUND = AAK_DARK_SURFACES.medium;

type HexColor = `#${string}`;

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
      seed.toUpperCase() === DEFAULT_SEED ? '#2A2520' : (seed.toUpperCase() as HexColor);
    const primary = baseInk;
    return {
      primary,
      onPrimary: readableOnColor(primary),
      primaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.82),
      onPrimaryContainer: '#1D1B18',
      inversePrimary: mixHex(primary, '#EFE9DF', 0.65),
      secondary: mixHex(primary, '#544F47', 0.35),
      onSecondary: '#F5F0E7',
      secondaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.84),
      onSecondaryContainer: '#1D1B18',
      tertiary: mixHex(primary, '#746B5E', 0.45),
      onTertiary: '#F5F0E7',
      tertiaryContainer: mixHex(primary, AAK_LIGHT_SURFACES.canvas, 0.80),
      onTertiaryContainer: '#1D1B18',
      surfaceTint: primary,
      primaryFixed: mixHex(primary, '#EFE9DF', 0.80),
      primaryFixedDim: mixHex(primary, '#EFE9DF', 0.58),
      onPrimaryFixed: '#1D1B18',
      onPrimaryFixedVariant: '#423E38',
      secondaryFixed: mixHex(primary, '#EFE9DF', 0.80),
      secondaryFixedDim: mixHex(primary, '#EFE9DF', 0.58),
      onSecondaryFixed: '#1D1B18',
      onSecondaryFixedVariant: '#423E38',
      tertiaryFixed: mixHex(primary, '#EFE9DF', 0.80),
      tertiaryFixedDim: mixHex(primary, '#EFE9DF', 0.58),
      onTertiaryFixed: '#1D1B18',
      onTertiaryFixedVariant: '#423E38',
      ...getAAKSurfaceRoles('light'),
    } as const;
  }

  const primary = (
    seed.toUpperCase() === DEFAULT_SEED ? '#F4F1EA' : seed.toUpperCase()
  ) as HexColor;
  const primaryContainer = mixHex(primary, '#0F131C', 0.72);
  const fixed = mixHex(primary, '#F4F1EA', 0.76);
  const fixedDim = mixHex(primary, '#F4F1EA', 0.48);

  return {
    primary,
    onPrimary: readableOnColor(primary),
    primaryContainer,
    onPrimaryContainer: mixHex(primary, '#F4F1EA', 0.82),
    inversePrimary: mixHex(primary, '#0F131C', 0.25),
    secondary: mixHex(primary, '#F4F1EA', 0.24),
    onSecondary: readableOnColor(mixHex(primary, '#F4F1EA', 0.24)),
    secondaryContainer: mixHex(primary, '#0F131C', 0.76),
    onSecondaryContainer: mixHex(primary, '#F4F1EA', 0.86),
    tertiary: mixHex(primary, '#F4F1EA', 0.4),
    onTertiary: readableOnColor(mixHex(primary, '#F4F1EA', 0.4)),
    tertiaryContainer: mixHex(primary, '#0F131C', 0.8),
    onTertiaryContainer: mixHex(primary, '#F4F1EA', 0.86),
    surfaceTint: primary,
    primaryFixed: fixed,
    primaryFixedDim: fixedDim,
    onPrimaryFixed: '#1D1B18',
    onPrimaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    secondaryFixed: fixed,
    secondaryFixedDim: fixedDim,
    onSecondaryFixed: '#1D1B18',
    onSecondaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    tertiaryFixed: fixed,
    tertiaryFixedDim: fixedDim,
    onTertiaryFixed: '#1D1B18',
    onTertiaryFixedVariant: mixHex(primary, '#0F131C', 0.55),
    ...getAAKSurfaceRoles('dark'),
  } as const;
};

/**
 * Curated seed colors for AAK Stream's Light & Dark palettes.
 */
export const M3_SEEDS: SeedOption[] = [
  {name: 'Bone', color: DEFAULT_SEED},
  {name: 'Crimson', color: '#D93D45'},
  {name: 'Gold', color: '#D99B30'},
  {name: 'Steel', color: '#3B82F6'},
  {name: 'Twilight', color: '#8E7CC3'},
];

export const isCuratedSeed = (color: string): boolean =>
  M3_SEEDS.some(seed => seed.color.toLowerCase() === color.toLowerCase());
