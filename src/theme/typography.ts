import {PixelRatio, type TextStyle} from 'react-native';

export type TypographyToken = Pick<
  TextStyle,
  'fontFamily' | 'fontSize' | 'fontWeight' | 'letterSpacing' | 'lineHeight'
>;

export const FONT_FAMILIES = {
  /** Primary display & global system UI font (Google Fonts: Concert One). */
  brand: 'ConcertOne-Regular',
  /** Stronger/emboldened Concert One face registered natively on Android (weight 650/750). */
  brandBold: 'ConcertOne-Bold',
  uiRegular: 'ConcertOne-Regular',
  uiMedium: 'ConcertOne-Bold',
} as const;

/**
 * Global Concert One typography tokens with Android-registered emboldened
 * weight so every label, card, heading, and body string looks crisp, rich,
 * and bold across Light and Dark surfaces.
 */
const concert = (
  fontSize: number,
  lineHeight: number,
  letterSpacing = 0,
  _weight: 'regular' | 'bold' | 'heavy' = 'bold',
): TypographyToken => ({
  fontFamily: FONT_FAMILIES.brand,
  fontSize,
  lineHeight,
  letterSpacing,
  fontWeight: '400',
});

export const M3_TYPE = {
  // Global Concert One Typography Scale
  displayLarge: concert(54, 62, 0.05, 'heavy'),
  displayMedium: concert(44, 52, 0.05, 'heavy'),
  displaySmall: concert(36, 44, 0.05, 'heavy'),
  headlineLarge: concert(32, 40, 0.08, 'heavy'),
  headlineMedium: concert(28, 36, 0.08, 'heavy'),
  headlineSmall: concert(24, 32, 0.08, 'bold'),
  titleLarge: concert(22, 28, 0.08, 'bold'),
  titleMedium: concert(17, 24, 0.1, 'bold'),
  titleSmall: concert(15, 20, 0.08, 'bold'),
  bodyLarge: concert(16.5, 24, 0.1, 'bold'),
  bodyMedium: concert(14.5, 21, 0.1, 'regular'),
  bodySmall: concert(12.5, 17, 0.12, 'regular'),
  labelLarge: concert(14.5, 20, 0.1, 'bold'),
  labelMedium: concert(12.5, 17, 0.12, 'bold'),
  labelSmall: concert(11.5, 16, 0.14, 'bold'),
  displayLargeEmphasized: concert(54, 62, 0.05, 'heavy'),
  displayMediumEmphasized: concert(44, 52, 0.05, 'heavy'),
  displaySmallEmphasized: concert(36, 44, 0.05, 'heavy'),
  headlineLargeEmphasized: concert(32, 40, 0.08, 'heavy'),
  headlineMediumEmphasized: concert(28, 36, 0.08, 'heavy'),
  headlineSmallEmphasized: concert(24, 32, 0.08, 'heavy'),
  titleLargeEmphasized: concert(22, 28, 0.08, 'heavy'),
  titleMediumEmphasized: concert(17, 24, 0.1, 'heavy'),
  titleSmallEmphasized: concert(15, 20, 0.08, 'heavy'),
  bodyLargeEmphasized: concert(16.5, 24, 0.1, 'heavy'),
  bodyMediumEmphasized: concert(14.5, 21, 0.1, 'bold'),
  bodySmallEmphasized: concert(12.5, 17, 0.1, 'bold'),
  labelLargeEmphasized: concert(14.5, 20, 0.1, 'heavy'),
  labelMediumEmphasized: concert(12.5, 17, 0.12, 'heavy'),
  labelSmallEmphasized: concert(11.5, 16, 0.14, 'heavy'),

  // Semantic AAK Stream Typography Tokens (Global Concert One + Rich Contrast)
  displayHero: concert(31, 39, 0.08, 'heavy'),
  screenTitle: concert(25, 33, 0.08, 'heavy'),
  sectionTitle: concert(19, 25, 0.08, 'heavy'),
  cardTitle: concert(14.5, 20, 0.08, 'bold'),
  body: concert(14.5, 21, 0.1, 'bold'),
  secondaryBody: concert(13.5, 19, 0.1, 'regular'),
  caption: concert(12.5, 17, 0.12, 'regular'),
  label: concert(12.5, 17, 0.12, 'bold'),
  button: concert(14.5, 20, 0.1, 'heavy'),
  metadata: concert(12.5, 17, 0.12, 'bold'),
  playerTitle: concert(18, 24, 0.08, 'bold'),
  playerSubtitle: concert(13, 18, 0.08, 'regular'),
} as const satisfies Record<string, TypographyToken>;

export function getDpiSafeFontScale(): number {
  const fontScale = PixelRatio.getFontScale?.() ?? 1;
  return Math.min(1.12, Math.max(0.92, fontScale)) / Math.max(0.85, fontScale);
}

export type M3TypeRole = keyof typeof M3_TYPE;

export const SEMANTIC_TYPOGRAPHY = {
  displayHero: M3_TYPE.displayHero,
  screenTitle: M3_TYPE.screenTitle,
  sectionTitle: M3_TYPE.sectionTitle,
  cardTitle: M3_TYPE.cardTitle,
  body: M3_TYPE.body,
  secondaryBody: M3_TYPE.secondaryBody,
  caption: M3_TYPE.caption,
  label: M3_TYPE.label,
  button: M3_TYPE.button,
  metadata: M3_TYPE.metadata,
  playerTitle: M3_TYPE.playerTitle,
  playerSubtitle: M3_TYPE.playerSubtitle,
} as const;
