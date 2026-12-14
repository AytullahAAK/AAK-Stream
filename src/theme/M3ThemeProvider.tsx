import React, {useEffect, useMemo, useState} from 'react';
import {Appearance, AppState, useColorScheme, View} from 'react-native';
import {getMaterialColors} from '@expo/ui/jetpack-compose';
import {colorScheme as nativewindColorScheme, vars} from 'nativewind';
import useThemeStore from '../lib/zustand/themeStore';
import {M3_COLOR_ROLES, roleToCssVar} from './colors';
import {
  AAKThemeContext,
  M3HostThemeContext,
  M3PaletteContext,
} from './M3PaletteContext';
import {
  createCoherentAccentRoles,
  DEFAULT_SEED,
  getAAKSurfaceRoles,
} from './seeds';
import {getAAKThemeTokens, type AAKColorScheme} from './tokens';

export const M3ThemeProvider = ({children}: {children: React.ReactNode}) => {
  const primary = useThemeStore(state => state.primary);
  const source = useThemeStore(state => state.source);
  const themeMode = useThemeStore(state => state.themeMode ?? 'system');
  const hookScheme = useColorScheme();
  const [liveSystemScheme, setLiveSystemScheme] = useState<'light' | 'dark'>(
    () =>
      (Appearance.getColorScheme() ?? hookScheme) === 'light'
        ? 'light'
        : 'dark',
  );

  useEffect(() => {
    const syncScheme = (next?: string | null) => {
      const resolved = (next ?? Appearance.getColorScheme()) === 'light' ? 'light' : 'dark';
      setLiveSystemScheme(prev => (prev === resolved ? prev : resolved));
    };
    syncScheme(hookScheme);
    const appearanceSub = Appearance.addChangeListener(({colorScheme}) => {
      syncScheme(colorScheme);
    });
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        syncScheme(Appearance.getColorScheme());
      }
    });
    return () => {
      appearanceSub.remove();
      appStateSub.remove();
    };
  }, [hookScheme]);

  const resolvedScheme: AAKColorScheme =
    themeMode === 'system' ? liveSystemScheme : themeMode;

  useEffect(() => {
    try {
      nativewindColorScheme.set(resolvedScheme);
    } catch {}
  }, [resolvedScheme]);

  const {surfaces, glass} = useMemo(
    () => getAAKThemeTokens(resolvedScheme),
    [resolvedScheme],
  );

  const palette = useMemo(() => {
    const effectiveSeed =
      source === 'custom' && primary && primary.toUpperCase() !== '#FFFFFF'
        ? primary
        : DEFAULT_SEED;
    const generatedPalette = getMaterialColors({
      scheme: resolvedScheme,
      ...(source === 'custom' ? {seedColor: effectiveSeed} : {}),
    });
    const seedForRoles =
      source === 'wallpaper'
        ? String(generatedPalette?.primary || DEFAULT_SEED)
        : primary?.toUpperCase() === '#FFFFFF'
          ? '#FFFFFF'
          : effectiveSeed;
    const coherentRoles = createCoherentAccentRoles(seedForRoles, resolvedScheme);
    const surfaceRoles = getAAKSurfaceRoles(resolvedScheme);
    return {
      ...generatedPalette,
      ...coherentRoles,
      ...surfaceRoles,
      background: surfaces.canvas,
      onBackground: surfaces.inkPrimary,
      onSurface: surfaces.inkPrimary,
      onSurfaceVariant: surfaces.inkSecondary,
      outline: surfaces.outline,
      outlineVariant: surfaces.outlineHairline,
    } as const;
  }, [primary, resolvedScheme, source, surfaces]);

  const themeVars = useMemo(() => {
    const cssVars: Record<string, string> = {};
    for (const role of M3_COLOR_ROLES) {
      cssVars[roleToCssVar(role)] = String(palette[role]);
    }
    return vars(cssVars);
  }, [palette]);

  const hostTheme = useMemo(
    () => ({
      colorScheme: resolvedScheme,
      ...(source === 'custom' ? {seedColor: primary} : {}),
    }),
    [primary, resolvedScheme, source],
  );

  const aakTheme = useMemo(
    () => ({
      colorScheme: resolvedScheme,
      isDark: resolvedScheme === 'dark',
      themeMode,
      surfaces,
      glass,
    }),
    [glass, resolvedScheme, surfaces, themeMode],
  );

  return (
    <AAKThemeContext.Provider value={aakTheme}>
      <M3HostThemeContext.Provider value={hostTheme}>
        <M3PaletteContext.Provider value={palette}>
          <View style={[{flex: 1}, themeVars]}>{children}</View>
        </M3PaletteContext.Provider>
      </M3HostThemeContext.Provider>
    </AAKThemeContext.Provider>
  );
};
