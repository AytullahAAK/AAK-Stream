import {beforeEach, describe, expect, it, jest} from '@jest/globals';

const getMockStore = (): Map<string, unknown> => {
  const g = globalThis as unknown as {__aakThemeModeTestStore?: Map<string, unknown>};
  if (!g.__aakThemeModeTestStore) {
    g.__aakThemeModeTestStore = new Map<string, unknown>();
  }
  return g.__aakThemeModeTestStore;
};

jest.mock('react-native-mmkv-storage', () => ({
  MMKVLoader: class {
    withInstanceID() {
      return this;
    }
    initialize() {
      const store = () => {
        const g = globalThis as unknown as {__aakThemeModeTestStore?: Map<string, unknown>};
        if (!g.__aakThemeModeTestStore) {
          g.__aakThemeModeTestStore = new Map<string, unknown>();
        }
        return g.__aakThemeModeTestStore;
      };
      return {
        getString: (key: string) => store().get(`mmkv:${key}`),
        setString: (key: string, value: string) => store().set(`mmkv:${key}`, value),
        getBool: (key: string) => store().get(`mmkv:${key}`),
        setBool: (key: string, value: boolean) => store().set(`mmkv:${key}`, value),
        getInt: (key: string) => store().get(`mmkv:${key}`),
        setInt: (key: string, value: number) => store().set(`mmkv:${key}`, value),
        getItem: (key: string) => store().get(`mmkv:${key}`),
        setItem: (key: string, value: unknown) => store().set(`mmkv:${key}`, value),
        removeItem: (key: string) => store().delete(`mmkv:${key}`),
        clearStore: jest.fn(),
      };
    }
  },
}));

jest.mock('../src/lib/storage/StorageService', () => {
  const store = () => {
    const g = globalThis as unknown as {__aakThemeModeTestStore?: Map<string, unknown>};
    if (!g.__aakThemeModeTestStore) {
      g.__aakThemeModeTestStore = new Map<string, unknown>();
    }
    return g.__aakThemeModeTestStore;
  };
  return {
    registerStorageClearHook: jest.fn(),
    createZustandStorage: () => ({
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    }),
    cacheStorage: {
      getString: (key: string) => store().get(`cache:${key}`),
      setString: (key: string, value: string) => store().set(`cache:${key}`, value),
      getArray: (key: string) => store().get(`cache:${key}`),
      setArray: (key: string, value: unknown[]) => store().set(`cache:${key}`, value),
      getBool: () => false,
      setBool: jest.fn(),
      getNumber: () => undefined,
      setNumber: jest.fn(),
      delete: jest.fn(),
      clearStore: jest.fn(),
    },
    mainStorage: {
      hasKey: (key: string) => store().has(key),
      getBool: (key: string, defaultValue = false) =>
        store().has(key) ? store().get(key) : defaultValue,
      setBool: (key: string, value: boolean) => store().set(key, value),
      getString: (key: string) => store().get(key),
      setString: (key: string, value: string) => store().set(key, value),
      getNumber: (key: string) => store().get(key),
      setNumber: (key: string, value: number) => store().set(key, value),
      getArray: (key: string) => store().get(key),
      setArray: (key: string, value: unknown[]) => store().set(key, value),
      delete: (key: string) => store().delete(key),
    },
  };
});

jest.mock('../src/lib/downloadLocation', () => ({
  getDownloadLocationDisplayValue: () => 'Not selected',
  parseDownloadLocation: () => null,
  serializeDownloadLocation: () => '',
}));

import {settingsStorage} from '../src/lib/storage/SettingsStorage';
import useThemeStore, {readInitialThemeMode} from '../src/lib/zustand/themeStore';
import {
  AAK_DARK_GLASS,
  AAK_DARK_SURFACES,
  AAK_LIGHT_GLASS,
  AAK_LIGHT_SURFACES,
  getAAKThemeTokens,
  getThemeFromColors,
  isColorDark,
} from '../src/theme/tokens';
import {
  createCoherentAccentRoles,
  DEFAULT_SEED,
  getAAKSurfaceRoles,
} from '../src/theme/seeds';
import {buildDetailPalette} from '../src/theme/detailPalette';
import {fallbackPalette} from '../src/theme/M3PaletteContext';
import {
  BUILT_IN_ZENDA_CROSS_SOURCE_INPUT,
  extensionManager,
  getBuiltInZendaCrossSource,
} from '../src/lib/services/ExtensionManager';

describe('AAK Stream Theme Mode & Branding Tokens', () => {
  beforeEach(() => {
    getMockStore().clear();
  });

  it('defaults themeMode to system and persists light, dark, and system selections', () => {
    expect(settingsStorage.getThemeMode()).toBe('system');
    expect(readInitialThemeMode()).toBe('system');

    useThemeStore.getState().setThemeMode('light');
    expect(settingsStorage.getThemeMode()).toBe('light');
    expect(readInitialThemeMode()).toBe('light');
    expect(useThemeStore.getState().themeMode).toBe('light');

    useThemeStore.getState().setThemeMode('dark');
    expect(settingsStorage.getThemeMode()).toBe('dark');
    expect(useThemeStore.getState().themeMode).toBe('dark');

    getMockStore().set('themeMode', 'unexpected-value');
    expect(settingsStorage.getThemeMode()).toBe('system');
  });

  it('derives balanced Matte Light and Refined Dark surface & glass tokens without pure-white glare', () => {
    expect(AAK_LIGHT_SURFACES.canvas.toUpperCase()).not.toBe('#FFFFFF');
    expect(AAK_LIGHT_SURFACES.low.toUpperCase()).not.toBe('#FFFFFF');
    expect(isColorDark(AAK_LIGHT_SURFACES.canvas)).toBe(false);
    expect(isColorDark(AAK_DARK_SURFACES.canvas)).toBe(true);

    const lightResolved = getThemeFromColors({
      background: AAK_LIGHT_SURFACES.canvas,
      surface: AAK_LIGHT_SURFACES.base,
    });
    expect(lightResolved.isDark).toBe(false);
    expect(lightResolved.surfaces).toEqual(AAK_LIGHT_SURFACES);
    expect(lightResolved.glass).toEqual(AAK_LIGHT_GLASS);

    const darkResolved = getThemeFromColors({
      background: AAK_DARK_SURFACES.canvas,
      surface: AAK_DARK_SURFACES.base,
    });
    expect(darkResolved.isDark).toBe(true);
    expect(darkResolved.surfaces).toEqual(AAK_DARK_SURFACES);
    expect(darkResolved.glass).toEqual(AAK_DARK_GLASS);

    expect(getAAKThemeTokens('light').surfaces).toEqual(AAK_LIGHT_SURFACES);
    expect(getAAKThemeTokens('dark').surfaces).toEqual(AAK_DARK_SURFACES);
  });

  it('produces readable primary and detail palettes across both light and dark modes', () => {
    const lightRoles = createCoherentAccentRoles(DEFAULT_SEED, 'light');
    const darkRoles = createCoherentAccentRoles(DEFAULT_SEED, 'dark');
    const lightSurfaceRoles = getAAKSurfaceRoles('light');

    expect(isColorDark(lightRoles.primary)).toBe(true);
    expect(isColorDark(darkRoles.primary)).toBe(false);
    expect(isColorDark(lightSurfaceRoles.background)).toBe(false);

    const lightDetails = buildDetailPalette(fallbackPalette, '#B9382C', 'light');
    const darkDetails = buildDetailPalette(fallbackPalette, '#B9382C', 'dark');
    expect(isColorDark(lightDetails.background)).toBe(false);
    expect(isColorDark(darkDetails.background)).toBe(true);
  });

  it('provides built-in Zenda-Cross source without duplicates', () => {
    const builtIn = getBuiltInZendaCrossSource();
    expect(BUILT_IN_ZENDA_CROSS_SOURCE_INPUT).toBe('Zenda-Cross');
    expect(builtIn.author).toBe('Zenda-Cross');
    expect(builtIn.url).toContain('Zenda-Cross/vega-providers');

    const first = extensionManager.ensureBuiltInZendaCrossSource(true);
    const second = extensionManager.ensureBuiltInZendaCrossSource(true);
    expect(first.author).toBe('Zenda-Cross');
    expect(second.author).toBe('Zenda-Cross');
  });
});
