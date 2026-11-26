import type {MaterialColors} from './colors';
import {mixHex} from './seeds';
import {AAK_SURFACES} from './tokens';

/** Palette the Info page derives from a poster accent; shared with the remote player. */
export const buildDetailPalette = (
  colors: MaterialColors,
  imageAccent: string,
): MaterialColors => {
  const paleAccent = mixHex(imageAccent, '#FFFFFF', 0.72);
  const darkContent = '#12151C' as const;
  const tintedSurface = (base: string, amount: number) =>
    mixHex(base, imageAccent, amount);
  return {
    ...colors,
    primary: paleAccent,
    onPrimary: darkContent,
    primaryContainer: paleAccent,
    onPrimaryContainer: darkContent,
    secondary: mixHex(imageAccent, '#FFFFFF', 0.66),
    onSecondary: darkContent,
    secondaryContainer: mixHex(imageAccent, '#FFFFFF', 0.78),
    onSecondaryContainer: darkContent,
    tertiary: mixHex(imageAccent, '#FFFFFF', 0.62),
    onTertiary: darkContent,
    tertiaryContainer: mixHex(imageAccent, '#FFFFFF', 0.8),
    onTertiaryContainer: darkContent,
    surfaceTint: paleAccent,
    background: mixHex(imageAccent, AAK_SURFACES.canvas, 0.95),
    surface: tintedSurface(AAK_SURFACES.base, 0.08),
    surfaceDim: tintedSurface(AAK_SURFACES.dim, 0.06),
    surfaceContainerLowest: tintedSurface(AAK_SURFACES.lowest, 0.06),
    surfaceContainerLow: tintedSurface(AAK_SURFACES.low, 0.1),
    surfaceContainer: tintedSurface(AAK_SURFACES.medium, 0.12),
    surfaceContainerHigh: tintedSurface(AAK_SURFACES.high, 0.14),
    surfaceContainerHighest: tintedSurface(AAK_SURFACES.highest, 0.16),
    surfaceBright: tintedSurface(AAK_SURFACES.bright, 0.18),
    surfaceVariant: tintedSurface(AAK_SURFACES.variant, 0.14),
    outline: mixHex(imageAccent, AAK_SURFACES.inkPrimary, 0.48),
    outlineVariant: tintedSurface('#2D3340', 0.2),
  };
};
