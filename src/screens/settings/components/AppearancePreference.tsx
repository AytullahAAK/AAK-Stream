import {SettingsSearchAnchor} from '../../../components/ui/SettingsSearchTarget';
import React, {useState} from 'react';
import {Platform, ToastAndroid, useColorScheme, View} from 'react-native';
import {isDynamicColorAvailable} from '@expo/ui/jetpack-compose';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import useThemeStore, {type ThemeMode} from '../../../lib/zustand/themeStore';
import {M3_SEEDS} from '../../../theme/seeds';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../../theme/tokens';
import AppText from '../../../components/ui/Text';
import Surface from '../../../components/ui/Surface';
import SettingsSwitchRow from '../../../components/ui/SettingsSwitchRow';
import {setLauncherIcon, type LauncherIcon} from '../../../lib/launcherIcon';
import {settingsStorage} from '../../../lib/storage';
import {TVFocusable} from '../../../components/tv/TVFocusable';
import {isTV} from '../../../lib/tv';

const LAUNCHER_ICONS: Array<{id: LauncherIcon; label: string; color: string}> =
  [
    {id: 'white', label: 'Bone', color: '#F5F3EE'},
    {id: 'tomato', label: 'Crimson', color: '#E5484D'},
    {id: 'gray', label: 'Obsidian', color: '#8E96A8'},
    {id: 'blue', label: 'Steel', color: '#4E92F9'},
    {id: 'lavender', label: 'Twilight', color: '#B2A4D4'},
  ];

const THEME_MODE_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  subtitle: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}> = [
  {
    mode: 'system',
    label: 'System Default',
    subtitle: 'Follow device theme',
    icon: 'cellphone-cog',
  },
  {
    mode: 'light',
    label: 'Matte Light',
    subtitle: 'Warm champagne ambient',
    icon: 'white-balance-sunny',
  },
  {
    mode: 'dark',
    label: 'Refined Dark',
    subtitle: 'Obsidian ambient glow',
    icon: 'weather-night',
  },
];

const AppearancePreference = () => {
  const source = useThemeStore(state => state.source);
  const setSource = useThemeStore(state => state.setSource);
  const primary = useThemeStore(state => state.primary);
  const setPrimary = useThemeStore(state => state.setPrimary);
  const themeMode = useThemeStore(state => state.themeMode ?? 'system');
  const setThemeMode = useThemeStore(state => state.setThemeMode);
  const systemScheme = useColorScheme();
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const [launcherIcon, setSelectedLauncherIcon] = useState<LauncherIcon>(() =>
    settingsStorage.getLauncherIcon(),
  );
  const [dynamicInfoAccentEnabled, setDynamicInfoAccentEnabled] = useState(() =>
    settingsStorage.isDynamicInfoAccentEnabled(),
  );

  const wallpaperActive = source === 'wallpaper';
  const activeSystemHint =
    themeMode === 'system'
      ? `Currently following Android (${systemScheme === 'light' ? 'Matte Light' : 'Refined Dark'} ambient)`
      : themeMode === 'light'
        ? 'Warm champagne ivory with soft ambient illumination'
        : 'Obsidian midnight slate with diffused ambient lighting';

  return (
    <View className="mb-6">
      <AppText role="labelLarge" className="mb-3 text-m3-on-surface-variant">
        Theme
      </AppText>
      <Surface level="low" className="mb-6 overflow-hidden">
        <View className="p-4">
          <SettingsSearchAnchor label="Theme mode">
            <AppText role="bodyLargeEmphasized" className="text-m3-on-surface">
              Theme mode
            </AppText>
          </SettingsSearchAnchor>
          <AppText role="bodySmall" className="mt-1 text-m3-on-surface-variant">
            {activeSystemHint}
          </AppText>
          <View className="mt-4 flex-row gap-2.5">
            {THEME_MODE_OPTIONS.map(option => {
              const selected = themeMode === option.mode;
              return (
                <TVFocusable
                  key={option.mode}
                  testID={`theme-mode-${option.mode}`}
                  accessibilityRole="radio"
                  accessibilityLabel={`${option.label}: ${option.subtitle}`}
                  accessibilityState={{selected}}
                  borderRadius={16}
                  onPress={() => setThemeMode(option.mode)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    backgroundColor: selected
                      ? colors.secondaryContainer
                      : colors.surfaceContainerHigh,
                    borderColor: selected ? colors.primary : glass.border,
                    borderRadius: 16,
                    borderWidth: selected ? 1.5 : 1,
                    minHeight: 84,
                    justifyContent: 'center',
                    paddingHorizontal: 8,
                    paddingVertical: 12,
                  }}>
                  <MaterialCommunityIcons
                    name={option.icon}
                    size={22}
                    color={
                      selected ? colors.primary : colors.onSurfaceVariant
                    }
                  />
                  <AppText
                    role="labelLargeEmphasized"
                    numberOfLines={1}
                    style={{
                      color: selected
                        ? colors.onSecondaryContainer
                        : colors.onSurface,
                      marginTop: 8,
                      textAlign: 'center',
                    }}>
                    {option.label}
                  </AppText>
                  <AppText
                    role="labelSmall"
                    numberOfLines={1}
                    style={{
                      color: selected
                        ? colors.onSecondaryContainer
                        : colors.onSurfaceVariant,
                      marginTop: 2,
                      opacity: selected ? 0.85 : 1,
                      textAlign: 'center',
                    }}>
                    {option.subtitle}
                  </AppText>
                </TVFocusable>
              );
            })}
          </View>
        </View>
      </Surface>

      <AppText role="labelLarge" className="mb-3 text-m3-on-surface-variant">
        Accent & Icon
      </AppText>
      <Surface level="low" className="overflow-hidden">
        <TVFocusable
          testID="accent-source-wallpaper"
          disabled={!isDynamicColorAvailable}
          onPress={() => setSource('wallpaper')}
          borderRadius={12}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 16,
          }}>
          <View
            className="mr-4 h-11 w-11 items-center justify-center rounded-2xl"
            style={{backgroundColor: colors.tertiaryContainer}}>
            <MaterialCommunityIcons
              name="wallpaper"
              size={22}
              color={colors.onTertiaryContainer}
            />
          </View>
          <View className="mr-4 flex-1 shrink">
            <AppText
              role="bodyLargeEmphasized"
              numberOfLines={1}
              className="text-m3-on-surface">
              Wallpaper colors
            </AppText>
            <AppText
              role="bodySmall"
              numberOfLines={2}
              className="mt-1 text-m3-on-surface-variant">
              {isDynamicColorAvailable
                ? 'Match the system Material You palette'
                : 'Requires Android 12 or newer'}
            </AppText>
          </View>
          {wallpaperActive && isDynamicColorAvailable ? (
            <MaterialCommunityIcons
              name="check-circle"
              size={22}
              color={colors.primary}
            />
          ) : null}
        </TVFocusable>

        <View className="h-px bg-m3-outline-variant" />

        <View className="p-4">
          <SettingsSearchAnchor label="Accent color">
            <AppText role="bodyLargeEmphasized" className="text-m3-on-surface">
              Accent color
            </AppText>
          </SettingsSearchAnchor>
          <AppText role="bodySmall" className="mt-1 text-m3-on-surface-variant">
            Choose a curated accent for AAK Stream's palette
          </AppText>
          <View className="mt-4 flex-row flex-wrap gap-3">
            {M3_SEEDS.map(seed => {
              const isSelected =
                source === 'custom' &&
                primary.toLowerCase() === seed.color.toLowerCase();
              return (
                <TVFocusable
                  key={seed.color}
                  testID={`accent-seed-${seed.name}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${seed.name} accent color`}
                  accessibilityState={{selected: isSelected}}
                  borderRadius={18}
                  onPress={() => {
                    setSource('custom');
                    setPrimary(seed.color);
                  }}
                  style={{
                    backgroundColor: seed.color,
                    borderColor: isSelected
                      ? colors.onSurface
                      : colors.outlineVariant,
                    borderRadius: 18,
                    borderWidth: isSelected ? 3 : 1,
                    height: 52,
                    width: 52,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <MaterialCommunityIcons
                    name={isSelected ? 'check' : 'palette'}
                    size={22}
                    color={isSelected ? colors.scrim : '#17100F'}
                  />
                </TVFocusable>
              );
            })}
          </View>
        </View>

        <View className="h-px bg-m3-outline-variant" />

        {Platform.OS === 'android' ? (
          <View className="p-4">
            <SettingsSearchAnchor label="Launcher icon">
              <AppText role="bodyLargeEmphasized" className="text-m3-on-surface">
                Launcher icon
              </AppText>
            </SettingsSearchAnchor>
            <AppText
              role="bodySmall"
              className="mt-1 text-m3-on-surface-variant">
              {isTV
                ? 'Choose the icon color shown on your home screen. It applies after you leave AAK Stream.'
                : 'Choose the icon color shown on your home screen'}
            </AppText>
            <View className="mt-4 flex-row gap-3">
              {LAUNCHER_ICONS.map(icon => {
                const isSelected = launcherIcon === icon.id;
                return (
                  <TVFocusable
                    key={icon.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${icon.label} launcher icon`}
                    accessibilityState={{selected: isSelected}}
                    borderRadius={18}
                    onPress={async () => {
                      try {
                        await setLauncherIcon(icon.id);
                        settingsStorage.setLauncherIcon(icon.id);
                        setSelectedLauncherIcon(icon.id);
                      } catch {
                        ToastAndroid.show('Could not change the launcher icon', ToastAndroid.LONG);
                      }
                    }}
                    style={{
                      alignItems: 'center',
                      backgroundColor: icon.color,
                      borderColor: isSelected
                        ? colors.onSurface
                        : colors.outlineVariant,
                      borderRadius: 18,
                      borderWidth: isSelected ? 3 : 1,
                      height: 52,
                      justifyContent: 'center',
                      width: 52,
                    }}>
                    <MaterialCommunityIcons
                      name={isSelected ? 'check' : 'palette-outline'}
                      size={22}
                      color={
                        isSelected
                          ? icon.id === 'white'
                            ? '#211F1E'
                            : colors.scrim
                          : icon.id === 'white'
                            ? '#211F1E'
                            : '#17100F'
                      }
                    />
                  </TVFocusable>
                );
              })}
            </View>
          </View>
        ) : null}

        <SettingsSwitchRow
          title="Dynamic info accent"
          description="Match the info page accent to each title's artwork"
          value={dynamicInfoAccentEnabled}
          onValueChange={enabled => {
            setDynamicInfoAccentEnabled(enabled);
            settingsStorage.setDynamicInfoAccentEnabled(enabled);
          }}
        />
      </Surface>
    </View>
  );
};

export default AppearancePreference;
