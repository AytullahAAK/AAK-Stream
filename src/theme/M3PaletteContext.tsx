import React, {createContext, useContext} from 'react';
import type {MaterialColors} from './colors';
import {
  AAK_DARK_GLASS,
  AAK_DARK_SURFACES,
  getAAKThemeTokens,
  type AAKColorScheme,
  type AAKGlassPalette,
  type AAKSurfacePalette,
} from './tokens';
import type {ThemeMode} from '../lib/storage/SettingsStorage';

export type M3HostTheme = {
  colorScheme: AAKColorScheme;
  seedColor?: string;
};

export interface AAKThemeContextValue {
  colorScheme: AAKColorScheme;
  isDark: boolean;
  themeMode: ThemeMode;
  surfaces: AAKSurfacePalette;
  glass: AAKGlassPalette;
}

export const fallbackPalette: MaterialColors = {
  primary: '#E3E3E6',
  onPrimary: '#1A1C1E',
  primaryContainer: '#2E323B',
  onPrimaryContainer: '#E3E3E6',
  inversePrimary: '#44474E',
  secondary: '#C4C7C5',
  onSecondary: '#1F2127',
  secondaryContainer: '#2B2F37',
  onSecondaryContainer: '#E3E3E6',
  tertiary: '#B8BDC7',
  onTertiary: '#1F2127',
  tertiaryContainer: '#262930',
  onTertiaryContainer: '#E3E3E6',
  background: AAK_DARK_SURFACES.canvas,
  onBackground: AAK_DARK_SURFACES.inkPrimary,
  surface: AAK_DARK_SURFACES.base,
  onSurface: AAK_DARK_SURFACES.inkPrimary,
  surfaceVariant: AAK_DARK_SURFACES.variant,
  onSurfaceVariant: AAK_DARK_SURFACES.inkSecondary,
  surfaceTint: '#E3E3E6',
  inverseSurface: '#E3E3E6',
  inverseOnSurface: '#1A1C1E',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: AAK_DARK_SURFACES.outline,
  outlineVariant: AAK_DARK_SURFACES.outlineHairline,
  scrim: '#000000',
  surfaceBright: AAK_DARK_SURFACES.bright,
  surfaceDim: AAK_DARK_SURFACES.dim,
  surfaceContainer: AAK_DARK_SURFACES.medium,
  surfaceContainerHigh: AAK_DARK_SURFACES.high,
  surfaceContainerHighest: AAK_DARK_SURFACES.highest,
  surfaceContainerLow: AAK_DARK_SURFACES.low,
  surfaceContainerLowest: AAK_DARK_SURFACES.lowest,
  primaryFixed: '#E3E3E6',
  primaryFixedDim: '#C4C7C5',
  onPrimaryFixed: '#1A1C1E',
  onPrimaryFixedVariant: '#44474E',
  secondaryFixed: '#E3E3E6',
  secondaryFixedDim: '#C4C7C5',
  onSecondaryFixed: '#1A1C1E',
  onSecondaryFixedVariant: '#44474E',
  tertiaryFixed: '#E3E3E6',
  tertiaryFixedDim: '#C4C7C5',
  onTertiaryFixed: '#1A1C1E',
  onTertiaryFixedVariant: '#44474E',
};

const defaultAAKTheme: AAKThemeContextValue = {
  colorScheme: 'dark',
  isDark: true,
  themeMode: 'system',
  surfaces: AAK_DARK_SURFACES,
  glass: AAK_DARK_GLASS,
};

export const M3PaletteContext = createContext<MaterialColors>(fallbackPalette);
export const M3HostThemeContext = createContext<M3HostTheme>({
  colorScheme: 'dark',
});
export const AAKThemeContext = createContext<AAKThemeContextValue>(defaultAAKTheme);

export const useM3Colors = (): MaterialColors => useContext(M3PaletteContext);
export const useM3HostTheme = (): M3HostTheme => useContext(M3HostThemeContext);
export const useAAKTheme = (): AAKThemeContextValue => {
  const ctx = useContext(AAKThemeContext);
  const hostTheme = useContext(M3HostThemeContext);
  if (ctx?.surfaces && ctx?.glass) {
    return ctx;
  }
  const scheme: AAKColorScheme = hostTheme?.colorScheme === 'light' ? 'light' : 'dark';
  const tokens = getAAKThemeTokens(scheme);
  return {
    colorScheme: scheme,
    isDark: scheme === 'dark',
    themeMode: scheme,
    ...tokens,
  };
};
