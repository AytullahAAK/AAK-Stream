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
  readonly scrimTop: string;
  readonly scrimMid: string;
  readonly scrimBottom: string;
  readonly backdrop: string;
  readonly artworkButtonFill: string;
  readonly artworkPillFill: string;
  readonly artworkBorder: string;
}

// Matte Light: warm champagne ivory, soft beige, and muted silver with gentle surface depth (never stark #FFFFFF).
export const AAK_LIGHT_SURFACES: AAKSurfacePalette = {
  canvas: '#EFE9DF',
  base: '#EAE2D6',
  dim: '#E2D9CB',
  lowest: '#E5DDD0',
  low: '#F5F0E7',
  medium: '#EDE6DA',
  high: '#E3DBCD',
  highest: '#D8CFC0',
  bright: '#CCC2B2',
  variant: '#DDD5C7',
  inkPrimary: '#1D1B18',
  inkSecondary: '#5F5A53',
  outline: '#8B857B',
  outlineHairline: '#D4CBBC',
};

// Refined Dark: balanced obsidian-slate surfaces with luminous depth (never flat #000000).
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
  inkPrimary: '#F4F1EA',
  inkSecondary: '#ADB4C4',
  outline: '#767E91',
  outlineHairline: '#2E364A',
};

export const AAK_DARK_GLASS: AAKGlassPalette = {
  fill: 'rgba(24, 30, 44, 0.78)',
  fillStrong: 'rgba(17, 22, 33, 0.90)',
  pillFill: 'rgba(34, 41, 58, 0.74)',
  selectionFill: 'rgba(244, 241, 234, 0.14)',
  selectionHighlight: 'rgba(244, 241, 234, 0.09)',
  border: 'rgba(244, 241, 234, 0.12)',
  borderStrong: 'rgba(244, 241, 234, 0.22)',
  scrimTop: 'rgba(15, 19, 28, 0.72)',
  scrimMid: 'rgba(15, 19, 28, 0.26)',
  scrimBottom: '#0F131C',
  backdrop: 'rgba(9, 12, 19, 0.66)',
  artworkButtonFill: 'rgba(16, 20, 30, 0.66)',
  artworkPillFill: 'rgba(20, 25, 37, 0.74)',
  artworkBorder: 'rgba(244, 241, 234, 0.20)',
};

export const AAK_LIGHT_GLASS: AAKGlassPalette = {
  fill: 'rgba(245, 240, 231, 0.82)',
  fillStrong: 'rgba(239, 233, 223, 0.92)',
  pillFill: 'rgba(227, 219, 205, 0.84)',
  selectionFill: 'rgba(29, 27, 24, 0.08)',
  selectionHighlight: 'rgba(248, 244, 237, 0.62)',
  border: 'rgba(29, 27, 24, 0.10)',
  borderStrong: 'rgba(29, 27, 24, 0.18)',
  scrimTop: 'rgba(22, 20, 18, 0.36)',
  scrimMid: 'rgba(22, 20, 18, 0.12)',
  scrimBottom: '#EFE9DF',
  backdrop: 'rgba(26, 24, 20, 0.38)',
  artworkButtonFill: 'rgba(24, 22, 20, 0.54)',
  artworkPillFill: 'rgba(24, 22, 20, 0.62)',
  artworkBorder: 'rgba(245, 240, 231, 0.28)',
};

export interface AmbientAtmosphere {
  readonly base: string;
  readonly primaryGlow: string;
  readonly secondaryGlow: string;
  readonly accentGlow: string;
}

const DEFAULT_LIGHT_AMBIENT: AmbientAtmosphere = {
  base: AAK_LIGHT_SURFACES.canvas,
  primaryGlow: '#E6CFAF', // warm champagne amber
  secondaryGlow: '#CFD6DF', // muted silver mist
  accentGlow: '#E3C6BD', // soft rose-sand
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
    // Keep light ambient blooms pastel, warm, and soft against champagne ivory.
    const primaryGlow = blendHex(anchor, '#EFE9DF', 0.56);
    const secondaryGlow = normalizedSecondary
      ? blendHex(normalizedSecondary, '#EAE2D6', 0.62)
      : blendHex(anchor, '#D3D9E2', 0.68);
    const accentGlow = blendHex(anchor, '#F3DEC9', 0.65);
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
