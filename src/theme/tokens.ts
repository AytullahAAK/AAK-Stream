export type AAKColorScheme = 'light' | 'dark';

export const AAK_BRAND = {
  name: 'AAK Stream',
  shortName: 'AAK',
  tagline: 'Curated Cinema Studio',
  accentDefault: '#F4F2ED',
  accentDefaultLight: '#2A2520',
  accentCrimson: '#D93D45',
  accentGold: '#D99B30',
  accentSteel: '#3B82F6',
  accentTwilight: '#8E7CC3',
} as const;

export type AAKHexColor = `#${string}`;

export interface AAKSurfacePalette {
  readonly canvas: AAKHexColor;
  readonly base: AAKHexColor;
  readonly dim: AAKHexColor;
  readonly lowest: AAKHexColor;
  readonly low: AAKHexColor;
  readonly medium: AAKHexColor;
  readonly high: AAKHexColor;
  readonly highest: AAKHexColor;
  readonly bright: AAKHexColor;
  readonly variant: AAKHexColor;
  readonly inkPrimary: AAKHexColor;
  readonly inkSecondary: AAKHexColor;
  readonly outline: AAKHexColor;
  readonly outlineHairline: AAKHexColor;
}

export interface AAKGlassPalette {
  readonly fill: string;
  readonly fillStrong: string;
  readonly pillFill: string;
  readonly selectionFill: string;
  readonly selectionHighlight: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly specularHighlight: string;
  readonly gradientTop: string;
  readonly gradientBottom: string;
  readonly scrimTop: string;
  readonly scrimMid: string;
  readonly scrimBottom: string;
  readonly backdrop: string;
  readonly artworkButtonFill: string;
  readonly artworkPillFill: string;
  readonly artworkBorder: string;
  readonly playerSurface: string;
  readonly playerBorder: string;
}

// Frosted Matte Light: warm champagne ivory with crisp high-contrast ink so bold text pops cleanly.
export const AAK_LIGHT_SURFACES: AAKSurfacePalette = {
  canvas: '#EFE9DF',
  base: '#EAE2D6',
  dim: '#E2D9CB',
  lowest: '#F5F0E7',
  low: '#EDE6DA',
  medium: '#E5DDD0',
  high: '#DDD4C6',
  highest: '#D3C9B9',
  bright: '#FAF7F1',
  variant: '#DDD5C7',
  inkPrimary: '#0E0D0B',
  inkSecondary: '#3A3631',
  outline: '#787166',
  outlineHairline: '#CFC6B6',
};

// Frosted Refined Dark: luminous obsidian-slate canvas with rich white & high-contrast secondary ink.
export const AAK_DARK_SURFACES: AAKSurfacePalette = {
  canvas: '#0F131C',
  base: '#131823',
  dim: '#0B0F17',
  lowest: '#111620',
  low: '#181E2C',
  medium: '#1F2636',
  high: '#272F42',
  highest: '#313A50',
  bright: '#3B465E',
  variant: '#22293A',
  inkPrimary: '#FFFFFF',
  inkSecondary: '#CDD5E4',
  outline: '#868FA3',
  outlineHairline: '#333C52',
};

export const AAK_DARK_GLASS: AAKGlassPalette = {
  fill: 'rgba(24, 30, 44, 0.68)',
  fillStrong: 'rgba(17, 22, 33, 0.84)',
  pillFill: 'rgba(34, 41, 58, 0.66)',
  selectionFill: 'rgba(255, 255, 255, 0.16)',
  selectionHighlight: 'rgba(255, 255, 255, 0.12)',
  border: 'rgba(244, 241, 234, 0.16)',
  borderStrong: 'rgba(244, 241, 234, 0.28)',
  specularHighlight: 'rgba(255, 255, 255, 0.22)',
  gradientTop: 'rgba(38, 46, 66, 0.82)',
  gradientBottom: 'rgba(17, 22, 33, 0.72)',
  scrimTop: 'rgba(15, 19, 28, 0.72)',
  scrimMid: 'rgba(15, 19, 28, 0.26)',
  scrimBottom: '#0F131C',
  backdrop: 'rgba(9, 12, 19, 0.64)',
  artworkButtonFill: 'rgba(16, 20, 30, 0.66)',
  artworkPillFill: 'rgba(20, 25, 37, 0.74)',
  artworkBorder: 'rgba(244, 241, 234, 0.24)',
  playerSurface: 'rgba(15, 19, 28, 0.92)',
  playerBorder: 'rgba(244, 241, 234, 0.18)',
};

export const AAK_LIGHT_GLASS: AAKGlassPalette = {
  fill: 'rgba(255, 253, 249, 0.72)',
  fillStrong: 'rgba(255, 255, 255, 0.86)',
  pillFill: 'rgba(255, 252, 246, 0.64)',
  selectionFill: 'rgba(14, 13, 11, 0.09)',
  selectionHighlight: 'rgba(255, 255, 255, 0.88)',
  border: 'rgba(29, 27, 24, 0.14)',
  borderStrong: 'rgba(29, 27, 24, 0.24)',
  specularHighlight: 'rgba(255, 255, 255, 0.86)',
  gradientTop: 'rgba(255, 254, 252, 0.90)',
  gradientBottom: 'rgba(249, 246, 240, 0.78)',
  scrimTop: 'rgba(22, 20, 18, 0.36)',
  scrimMid: 'rgba(22, 20, 18, 0.12)',
  scrimBottom: '#EFE9DF',
  backdrop: 'rgba(26, 24, 20, 0.38)',
  artworkButtonFill: 'rgba(24, 22, 20, 0.56)',
  artworkPillFill: 'rgba(24, 22, 20, 0.66)',
  artworkBorder: 'rgba(245, 240, 231, 0.30)',
  playerSurface: 'rgba(15, 19, 28, 0.92)',
  playerBorder: 'rgba(244, 241, 234, 0.18)',
};

export interface AmbientAtmosphere {
  readonly base: string;
  readonly primaryGlow: string;
  readonly secondaryGlow: string;
  readonly accentGlow: string;
}

const DEFAULT_LIGHT_AMBIENT: AmbientAtmosphere = {
  base: AAK_LIGHT_SURFACES.canvas,
  primaryGlow: '#EAE3D6', // champagne ivory mist
  secondaryGlow: '#D7DEE6', // cool platinum frost
  accentGlow: '#E8E2D6', // soft stone-ivory
};

const DEFAULT_DARK_AMBIENT: AmbientAtmosphere = {
  base: AAK_DARK_SURFACES.canvas,
  primaryGlow: '#2A395B', // deep twilight sapphire
  secondaryGlow: '#3E2B47', // warm plum cinema bloom
  accentGlow: '#234247', // subtle teal atmospheric haze
};

const normalizeHexColor = (hex?: string): string | undefined => {
  if (!hex || typeof hex !== 'string') return undefined;
  const clean = hex.trim();
  return /^#[0-9a-f]{6}$/i.test(clean) ? clean.toUpperCase() : undefined;
};

const blendHex = (fromHex: string, toHex: string, ratio: number): string => {
  const f = normalizeHexColor(fromHex);
  const t = normalizeHexColor(toHex);
  if (!f || !t) return fromHex;
  const clamped = Math.max(0, Math.min(1, ratio));
  const out = [1, 3, 5].map(idx => {
    const a = parseInt(f.slice(idx, idx + 2), 16);
    const b = parseInt(t.slice(idx, idx + 2), 16);
    return Math.round(a + (b - a) * clamped)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${out.join('')}`.toUpperCase();
};

/**
 * Generates restrained YouTube Ambient Mode-inspired diffused lighting tones
 * for AAK Stream's Light (champagne/silver/beige) and Dark (obsidian slate)
 * palettes, smoothly tinted by active seed or featured media artwork.
 */
export const resolveAmbientAtmosphere = (
  scheme: AAKColorScheme,
  seedColor?: string,
  artworkAccent?: string,
  secondaryArtworkAccent?: string,
): AmbientAtmosphere => {
  const baseDefaults =
    scheme === 'light' ? DEFAULT_LIGHT_AMBIENT : DEFAULT_DARK_AMBIENT;
  const normalizedArtwork = normalizeHexColor(artworkAccent);
  const normalizedSecondary = normalizeHexColor(secondaryArtworkAccent);
  const normalizedSeed =
    seedColor &&
    seedColor.toUpperCase() !== '#FFFFFF' &&
    seedColor.toUpperCase() !== AAK_BRAND.accentDefault
      ? normalizeHexColor(seedColor)
      : undefined;

  const anchor = normalizedArtwork || normalizedSeed;
  if (!anchor) {
    return baseDefaults;
  }

  if (scheme === 'light') {
    // Keep light ambient blooms airy, restrained, and luminous against champagne ivory.
    const primaryGlow = blendHex(anchor, '#EFE9DF', 0.66);
    const secondaryGlow = normalizedSecondary
      ? blendHex(normalizedSecondary, '#DCE2EA', 0.72)
      : blendHex(anchor, '#D7DEE6', 0.74);
    const accentGlow = blendHex(anchor, '#ECE6DA', 0.72);
    return {
      base: AAK_LIGHT_SURFACES.canvas,
      primaryGlow,
      secondaryGlow,
      accentGlow,
    };
  }

  // Keep dark ambient blooms luminous yet deep against obsidian slate.
  const primaryGlow = blendHex(anchor, '#0F131C', 0.58);
  const secondaryGlow = normalizedSecondary
    ? blendHex(normalizedSecondary, '#131823', 0.64)
    : blendHex(anchor, '#25213B', 0.68);
  const accentGlow = blendHex(anchor, '#162534', 0.66);
  return {
    base: AAK_DARK_SURFACES.canvas,
    primaryGlow,
    secondaryGlow,
    accentGlow,
  };
};

export const getAAKThemeTokens = (scheme: AAKColorScheme) =>
  scheme === 'light'
    ? {surfaces: AAK_LIGHT_SURFACES, glass: AAK_LIGHT_GLASS}
    : {surfaces: AAK_DARK_SURFACES, glass: AAK_DARK_GLASS};

export const isColorDark = (hex?: string): boolean => {
  if (!hex || typeof hex !== 'string') return true;
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
};

export const getThemeFromColors = (colors?: {
  background?: string;
  surface?: string;
}) => {
  const scheme: AAKColorScheme = isColorDark(
    colors?.background || colors?.surface,
  )
    ? 'dark'
    : 'light';
  return {
    colorScheme: scheme,
    isDark: scheme === 'dark',
    ...getAAKThemeTokens(scheme),
  };
};

export const withHexAlpha = (hex: string, alpha: number): string => {
  const clean = normalizeHexColor(hex);
  if (!clean) {
    return `rgba(17, 19, 22, ${alpha})`;
  }
  const red = parseInt(clean.slice(1, 3), 16);
  const green = parseInt(clean.slice(3, 5), 16);
  const blue = parseInt(clean.slice(5, 7), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

const projectionAlong = (
  x: number,
  y: number,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
): number => {
  const dx = ex - sx;
  const dy = ey - sy;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0) return 0;
  return Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy) / lenSq));
};

/**
 * Computes the exact composited RGB hex of AmbientBackdrop at a normalized
 * vertical screen position (`0` = top status bar, `0.42..0.5` = cover seam)
 * so hero/cover bottom fades melt with zero horizontal seam.
 */
export const resolveAmbientSeamColor = (
  atmosphere: AmbientAtmosphere,
  isDark: boolean,
  verticalProgress = 0.44,
): string => {
  const y = Math.max(0, Math.min(1, verticalProgress));
  const primaryAlpha = isDark ? 0.42 : 0.36;
  const secondaryAlpha = isDark ? 0.32 : 0.26;
  const accentAlpha = isDark ? 0.26 : 0.20;

  // Match the 3 AmbientBackdrop LinearGradient passes down the screen center (x = 0.5).
  const t1 = projectionAlong(0.5, y, 0.15, 0, 0.85, 0.72);
  const a1 =
    t1 <= 0.42
      ? primaryAlpha * (1 - (t1 / 0.42) * 0.42)
      : primaryAlpha * 0.58 * (1 - (t1 - 0.42) / 0.58);

  const t2 = projectionAlong(0.5, y, 0.85, 0, 0.15, 0.85);
  const a2 =
    t2 <= 0.45
      ? secondaryAlpha * (0.32 + (t2 / 0.45) * 0.68)
      : secondaryAlpha * (1 - (t2 - 0.45) / 0.55);

  const t3 = projectionAlong(0.5, y, 1, 0.08, 0, 0.92);
  const a3 = accentAlpha * (t3 <= 0.5 ? t3 * 2 : (1 - t3) * 2);

  let composited = blendHex(atmosphere.base, atmosphere.primaryGlow, a1);
  composited = blendHex(composited, atmosphere.secondaryGlow, a2);
  composited = blendHex(composited, atmosphere.accentGlow, a3);
  return composited;
};

// Backward-compatible default constants for non-component module scope usage.
export const AAK_SURFACES = AAK_DARK_SURFACES;
export const AAK_GLASS = AAK_DARK_GLASS;

export const AAK_RADII = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 28,
  pill: 999,
} as const;
