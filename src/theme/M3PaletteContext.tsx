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
  primary: '#FFB4A8',
  onPrimary: '#561F17',
  primaryContainer: '#73342A',
  onPrimaryContainer: '#FFDAD4',
  inversePrimary: '#914B40',
  secondary: '#E7BDB6',
  onSecondary: '#442925',
  secondaryContainer: '#5D3F3A',
  onSecondaryContainer: '#FFDAD4',
  tertiary: '#DEC48C',
  onTertiary: '#3D2F05',
  tertiaryContainer: '#554519',
  onTertiaryContainer: '#FBDFA6',
  background: AAK_DARK_SURFACES.canvas,
  onBackground: AAK_DARK_SURFACES.inkPrimary,
  surface: AAK_DARK_SURFACES.base,
  onSurface: AAK_DARK_SURFACES.inkPrimary,
  surfaceVariant: AAK_DARK_SURFACES.variant,
  onSurfaceVariant: AAK_DARK_SURFACES.inkSecondary,
  surfaceTint: '#FFB4A8',
  inverseSurface: '#F1DEDA',
  inverseOnSurface: '#382E2C',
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
  primaryFixed: '#FFDAD4',
  primaryFixedDim: '#FFB4A8',
  onPrimaryFixed: '#3A0905',
  onPrimaryFixedVariant: '#73342A',
  secondaryFixed: '#FFDAD4',
  secondaryFixedDim: '#E7BDB6',
  onSecondaryFixed: '#2C1511',
  onSecondaryFixedVariant: '#5D3F3A',
  tertiaryFixed: '#FBDFA6',
  tertiaryFixedDim: '#DEC48C',
  onTertiaryFixed: '#251A00',
  onTertiaryFixedVariant: '#554519',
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
  if (ctx?.surfaces && ctx?.glass) {
    return ctx;
  }
  const hostTheme = useContext(M3HostThemeContext);
  const scheme: AAKColorScheme = hostTheme?.colorScheme === 'light' ? 'light' : 'dark';
  const tokens = getAAKThemeTokens(scheme);
  return {
    colorScheme: scheme,
    isDark: scheme === 'dark',
    themeMode: scheme,
    ...tokens,
  };
};
