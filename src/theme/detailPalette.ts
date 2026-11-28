import type {MaterialColors} from './colors';
import {mixHex, readableOnColor} from './seeds';
import {AAK_DARK_SURFACES, AAK_LIGHT_SURFACES, type AAKColorScheme} from './tokens';

export const buildDetailPalette = (
  colors: MaterialColors,
  imageAccent: string,
  scheme: AAKColorScheme = 'dark',
): MaterialColors => {
  if (scheme === 'light') {
    const canvas = mixHex(imageAccent, AAK_LIGHT_SURFACES.canvas, 0.94);
    const card = mixHex(imageAccent, AAK_LIGHT_SURFACES.low, 0.89);
    const pill = mixHex(imageAccent, AAK_LIGHT_SURFACES.medium, 0.84);
    const strong = mixHex(imageAccent, AAK_LIGHT_SURFACES.highest, 0.78);
    const hairline = mixHex(imageAccent, AAK_LIGHT_SURFACES.outlineHairline, 0.76);
    const action = mixHex(imageAccent, '#221E1A', 0.62);

    return {
      ...colors,
      primary: action,
      onPrimary: readableOnColor(action),
      primaryContainer: strong,
      onPrimaryContainer: AAK_LIGHT_SURFACES.inkPrimary,
      secondaryContainer: pill,
      onSecondaryContainer: AAK_LIGHT_SURFACES.inkPrimary,
      background: canvas,
      surface: AAK_LIGHT_SURFACES.base,
      surfaceContainerLowest: AAK_LIGHT_SURFACES.lowest,
      surfaceContainerLow: card,
      surfaceContainer: pill,
      surfaceContainerHigh: strong,
      surfaceContainerHighest: mixHex(imageAccent, AAK_LIGHT_SURFACES.bright, 0.74),
      surfaceVariant: pill,
      outline: mixHex(imageAccent, AAK_LIGHT_SURFACES.outline, 0.72),
      outlineVariant: hairline,
    };
  }

  const surface = mixHex(imageAccent, AAK_DARK_SURFACES.canvas, 0.92);
  const raised = mixHex(imageAccent, AAK_DARK_SURFACES.medium, 0.88);
  const pill = mixHex(imageAccent, AAK_DARK_SURFACES.high, 0.84);
  const bright = mixHex(imageAccent, AAK_DARK_SURFACES.highest, 0.82);
  const action = mixHex(imageAccent, '#FFFFFF', 0.42);
  const hairline = mixHex(imageAccent, '#FFFFFF', 0.16);

  return {
    ...colors,
    primary: action,
    onPrimary: readableOnColor(action),
    primaryContainer: pill,
    onPrimaryContainer: AAK_DARK_SURFACES.inkPrimary,
    secondaryContainer: pill,
    onSecondaryContainer: AAK_DARK_SURFACES.inkPrimary,
    background: mixHex(imageAccent, AAK_DARK_SURFACES.canvas, 0.92),
    surface,
    surfaceContainerLowest: AAK_DARK_SURFACES.lowest,
    surfaceContainerLow: mixHex(imageAccent, AAK_DARK_SURFACES.low, 0.90),
    surfaceContainer: raised,
    surfaceContainerHigh: pill,
    surfaceContainerHighest: bright,
    surfaceVariant: pill,
    outline: hairline,
    outlineVariant: AAK_DARK_SURFACES.outlineHairline,
  };
};
