import {SettingsSearchAnchor} from '../../../components/ui/SettingsSearchTarget';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {isDynamicColorAvailable} from '@expo/ui/jetpack-compose';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import useThemeStore, {type ThemeMode} from '../../../lib/zustand/themeStore';
import {
  DEFAULT_SEED,
  enforceMatteHex,
  hexToHsl,
  hslToMatteHex,
  type MatteHsl,
} from '../../../theme/seeds';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {isColorDark} from '../../../theme/tokens';
import AppText from '../../../components/ui/Text';
import Surface from '../../../components/ui/Surface';
import SettingsSwitchRow from '../../../components/ui/SettingsSwitchRow';
import {settingsStorage} from '../../../lib/storage';
import {TVFocusable} from '../../../components/tv/TVFocusable';
import {FONT_FAMILIES} from '../../../theme/typography';

const SAT_MIN = 0.18;
const SAT_MAX = 0.68;
const LIGHT_MIN = 0.28;
const LIGHT_MAX = 0.58;

const MATTE_SPECTRUM_STOPS = [0, 60, 120, 180, 240, 300, 360].map(deg =>
  hslToMatteHex(deg, 0.56, 0.45),
);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const THEME_MODE_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  subtitle: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}> = [
  {
    mode: 'system',
    label: 'System default',
    subtitle: 'Follow system',
    icon: 'cellphone-cog',
  },
  {
    mode: 'light',
    label: 'Light',
    subtitle: 'Material Light',
    icon: 'white-balance-sunny',
  },
  {
    mode: 'dark',
    label: 'Dark',
    subtitle: 'Material Dark',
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
  const isDark = isColorDark(colors?.background || colors?.surface);
  const cardLevel = isDark ? 'low' : 'lowest';
  const [dynamicInfoAccentEnabled, setDynamicInfoAccentEnabled] = useState(() =>
    settingsStorage.isDynamicInfoAccentEnabled(),
  );

  const normalizedStoredSeed = useMemo(() => enforceMatteHex(primary), [primary]);
  const [draftHsl, setDraftHsl] = useState<MatteHsl>(() =>
    hexToHsl(normalizedStoredSeed),
  );
  const [hexDraft, setHexDraft] = useState<string>(normalizedStoredSeed);
  const [canvasSize, setCanvasSize] = useState({width: 260, height: 168});
  const [hueWidth, setHueWidth] = useState(260);
  const canvasOriginRef = useRef({x: 0, y: 0});
  const hueOriginRef = useRef(0);
  const latestHslRef = useRef(draftHsl);

  useEffect(() => {
    latestHslRef.current = draftHsl;
  }, [draftHsl]);

  useEffect(() => {
    const synced = hexToHsl(normalizedStoredSeed);
    setDraftHsl(synced);
    setHexDraft(normalizedStoredSeed);
  }, [normalizedStoredSeed]);

  const draftHex = useMemo(
    () => hslToMatteHex(draftHsl.h, draftHsl.s, draftHsl.l),
    [draftHsl],
  );

  const commitMatteColor = useCallback(
    (hsl: MatteHsl) => {
      const matte = hslToMatteHex(hsl.h, hsl.s, hsl.l);
      setHexDraft(matte);
      setSource('custom');
      setPrimary(matte);
    },
    [setPrimary, setSource],
  );

  const updateCanvasAt = useCallback(
    (x: number, y: number, commit: boolean) => {
      const rx = clamp01(x / Math.max(1, canvasSize.width));
      const ry = clamp01(y / Math.max(1, canvasSize.height));
      const next: MatteHsl = {
        h: latestHslRef.current.h,
        s: SAT_MIN + rx * (SAT_MAX - SAT_MIN),
        l: LIGHT_MAX - ry * (LIGHT_MAX - LIGHT_MIN),
      };
      latestHslRef.current = next;
      setDraftHsl(next);
      setHexDraft(hslToMatteHex(next.h, next.s, next.l));
      if (commit) {
        commitMatteColor(next);
      }
    },
    [canvasSize.height, canvasSize.width, commitMatteColor],
  );

  const updateHueAt = useCallback(
    (x: number, commit: boolean) => {
      const rx = clamp01(x / Math.max(1, hueWidth));
      const next: MatteHsl = {
        ...latestHslRef.current,
        h: Math.round(rx * 359),
      };
      latestHslRef.current = next;
      setDraftHsl(next);
      setHexDraft(hslToMatteHex(next.h, next.s, next.l));
      if (commit) {
        commitMatteColor(next);
      }
    },
    [commitMatteColor, hueWidth],
  );

  const handleHexChange = (text: string) => {
    const formatted = text.startsWith('#') ? text : `#${text}`;
    setHexDraft(formatted.toUpperCase());
    const clean = formatted.replace('#', '');
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      const matte = enforceMatteHex(`#${clean}`);
      const next = hexToHsl(matte);
      setDraftHsl(next);
      setSource('custom');
      setPrimary(matte);
    }
  };

  const handleResetDefault = () => {
    const next = hexToHsl(DEFAULT_SEED);
    setDraftHsl(next);
    setHexDraft(DEFAULT_SEED);
    setSource('custom');
    setPrimary(DEFAULT_SEED);
  };

  const satRatio = clamp01((draftHsl.s - SAT_MIN) / (SAT_MAX - SAT_MIN));
  const lightRatio = clamp01((LIGHT_MAX - draftHsl.l) / (LIGHT_MAX - LIGHT_MIN));
  const hueRatio = clamp01(draftHsl.h / 359);

  const wallpaperActive = source === 'wallpaper';
  const activeSystemHint =
    themeMode === 'system'
      ? `Following Android (${systemScheme === 'light' ? 'Light' : 'Dark'})`
      : themeMode === 'light'
        ? 'Light Material 3 surfaces'
        : 'Dark Material 3 surfaces';

  return (
    <View className="mb-6">
      <AppText
        role="titleSmall"
        style={{color: colors.primary, marginBottom: 8, paddingHorizontal: 8}}>
        Theme
      </AppText>
      <Surface level={cardLevel} className="mb-6 overflow-hidden">
        <View className="p-4">
          <SettingsSearchAnchor label="Theme mode">
            <AppText role="bodyLarge" className="text-m3-on-surface">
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
                    borderColor: selected ? colors.primary : colors.outlineVariant,
                    borderRadius: 16,
                    borderWidth: selected ? 1.5 : 1,
                    minHeight: 82,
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

      <AppText
        role="titleSmall"
        style={{color: colors.primary, marginBottom: 8, paddingHorizontal: 8}}>
        Accent color
      </AppText>
      <Surface level={cardLevel} className="overflow-hidden">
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
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}>
            <View style={{flex: 1}}>
              <SettingsSearchAnchor label="Accent color">
                <AppText role="bodyLargeEmphasized" className="text-m3-on-surface">
                  Custom matte accent
                </AppText>
              </SettingsSearchAnchor>
              <AppText role="bodySmall" className="mt-1 text-m3-on-surface-variant">
                Drag anywhere to pick any matte color
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset to default matte green"
              onPress={handleResetDefault}
              style={{
                backgroundColor: colors.surfaceContainerHigh,
                borderColor: colors.outlineVariant,
                borderRadius: 999,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 7,
              }}>
              <AppText role="labelMedium" style={{color: colors.primary}}>
                Default green
              </AppText>
            </Pressable>
          </View>

          {/* 2D Matte Richness / Tone Pad */}
          <View
            testID="matte-tone-canvas"
            onLayout={e => {
              const {width, height} = e.nativeEvent.layout;
              if (width > 0 && height > 0) setCanvasSize({width, height});
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={e => {
              canvasOriginRef.current = {
                x: e.nativeEvent.pageX - e.nativeEvent.locationX,
                y: e.nativeEvent.pageY - e.nativeEvent.locationY,
              };
              updateCanvasAt(e.nativeEvent.locationX, e.nativeEvent.locationY, false);
            }}
            onResponderMove={e => {
              updateCanvasAt(
                e.nativeEvent.pageX - canvasOriginRef.current.x,
                e.nativeEvent.pageY - canvasOriginRef.current.y,
                false,
              );
            }}
            onResponderRelease={e => {
              updateCanvasAt(
                e.nativeEvent.pageX - canvasOriginRef.current.x,
                e.nativeEvent.pageY - canvasOriginRef.current.y,
                true,
              );
            }}
            style={{
              borderColor: colors.outlineVariant,
              borderRadius: 18,
              borderWidth: 1,
              height: 168,
              marginTop: 14,
              overflow: 'hidden',
              width: '100%',
            }}>
            <LinearGradient
              colors={[
                hslToMatteHex(draftHsl.h, SAT_MIN, 0.45),
                hslToMatteHex(draftHsl.h, SAT_MAX, 0.44),
              ]}
              start={{x: 0, y: 0.5}}
              end={{x: 1, y: 0.5}}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.24)',
                'rgba(128, 128, 128, 0)',
                'rgba(10, 12, 16, 0.36)',
              ]}
              locations={[0, 0.48, 1]}
              style={StyleSheet.absoluteFill}
            />
            <View
              pointerEvents="none"
              style={{
                backgroundColor: draftHex,
                borderColor: '#FFFFFF',
                borderRadius: 13,
                borderWidth: 2.5,
                height: 26,
                left: Math.max(
                  4,
                  Math.min(clamp01(satRatio) * canvasSize.width - 13, canvasSize.width - 30),
                ),
                position: 'absolute',
                top: Math.max(
                  4,
                  Math.min(clamp01(lightRatio) * canvasSize.height - 13, canvasSize.height - 30),
                ),
                width: 26,
              }}
            />
          </View>

          {/* Horizontal Matte Hue Spectrum */}
          <View
            testID="matte-hue-slider"
            onLayout={e => {
              const {width} = e.nativeEvent.layout;
              if (width > 0) setHueWidth(width);
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={e => {
              hueOriginRef.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
              updateHueAt(e.nativeEvent.locationX, false);
            }}
            onResponderMove={e => {
              updateHueAt(e.nativeEvent.pageX - hueOriginRef.current, false);
            }}
            onResponderRelease={e => {
              updateHueAt(e.nativeEvent.pageX - hueOriginRef.current, true);
            }}
            style={{
              borderColor: colors.outlineVariant,
              borderRadius: 18,
              borderWidth: 1,
              height: 36,
              justifyContent: 'center',
              marginTop: 14,
              overflow: 'hidden',
              width: '100%',
            }}>
            <LinearGradient
              colors={MATTE_SPECTRUM_STOPS}
              start={{x: 0, y: 0.5}}
              end={{x: 1, y: 0.5}}
              style={StyleSheet.absoluteFill}
            />
            <View
              pointerEvents="none"
              style={{
                backgroundColor: hslToMatteHex(draftHsl.h, 0.56, 0.45),
                borderColor: '#FFFFFF',
                borderRadius: 14,
                borderWidth: 2.5,
                height: 28,
                left: Math.max(4, Math.min(hueRatio * hueWidth - 14, hueWidth - 32)),
                position: 'absolute',
                width: 28,
              }}
            />
          </View>

          {/* Active Matte Preview + Hex Input */}
          <View
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderColor: colors.outlineVariant,
              borderRadius: 16,
              borderWidth: 1,
              flexDirection: 'row',
              gap: 12,
              marginTop: 14,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}>
            <View
              style={{
                backgroundColor: draftHex,
                borderColor: colors.outline,
                borderRadius: 12,
                borderWidth: 1,
                height: 36,
                width: 36,
              }}
            />
            <View style={{flex: 1}}>
              <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
                Active matte hex
              </AppText>
              <TextInput
                accessibilityLabel="Custom matte accent hex color"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                onChangeText={handleHexChange}
                placeholder={DEFAULT_SEED}
                placeholderTextColor={colors.onSurfaceVariant}
                style={{
                  color: colors.onSurface,
                  fontFamily: FONT_FAMILIES.brand,
                  fontSize: 15,
                  padding: 0,
                }}
                value={hexDraft}
              />
            </View>
            <AppText
              role="labelSmall"
              style={{
                color: source === 'custom' ? colors.primary : colors.onSurfaceVariant,
              }}>
              {source === 'custom' ? 'Matte active' : 'Wallpaper'}
            </AppText>
          </View>
        </View>

        <View className="h-px bg-m3-outline-variant" />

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
