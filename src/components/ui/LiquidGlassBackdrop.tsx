import React, {useMemo} from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import {useAdaptivePerformanceStore} from '../../lib/performance/adaptivePerformance';

// Optional native glass modules: Metro bundles both on Android/iOS, while Jest tests
// that omit `expo-blur` or `react-native-linear-gradient` mocks fall back cleanly.
let BlurViewComponent: React.ComponentType<any> | null = null;
try {
  BlurViewComponent = require('expo-blur')?.BlurView ?? null;
} catch {
  BlurViewComponent = null;
}

let LinearGradientComponent: React.ComponentType<any> | null = null;
try {
  const gradientModule = require('react-native-linear-gradient');
  LinearGradientComponent =
    gradientModule?.default ?? gradientModule ?? null;
} catch {
  LinearGradientComponent = null;
}

export type LiquidGlassVariant = 'bar' | 'card' | 'pill' | 'popup' | 'modal';

const DARK_GLASS_SPECULAR = [
  'rgba(255, 255, 255, 0.14)',
  'rgba(255, 255, 255, 0.02)',
  'rgba(255, 255, 255, 0.07)',
];
const LIGHT_GLASS_SPECULAR = [
  'rgba(255, 255, 255, 0.28)',
  'rgba(255, 255, 255, 0.04)',
  'rgba(255, 255, 255, 0.14)',
];

const DARK_CARD_GRADIENT = [
  'rgba(24, 30, 44, 0.31)',
  'rgba(16, 21, 32, 0.34)',
  'rgba(8, 12, 20, 0.41)',
];
const LIGHT_CARD_GRADIENT = [
  'rgba(255, 255, 255, 0.56)',
  'rgba(250, 247, 241, 0.42)',
  'rgba(244, 240, 234, 0.52)',
];

const getVariantGradient = (
  variant: LiquidGlassVariant,
  isDark: boolean,
  hasLiveBlur: boolean,
): string[] => {
  switch (variant) {
    case 'bar':
      if (hasLiveBlur) {
        return isDark
          ? ['rgba(20, 25, 36, 0.48)', 'rgba(11, 14, 22, 0.62)']
          : ['rgba(255, 255, 255, 0.26)', 'rgba(245, 241, 235, 0.38)'];
      }
      return isDark
        ? ['rgba(20, 25, 36, 0.76)', 'rgba(11, 14, 22, 0.86)']
        : ['rgba(255, 254, 251, 0.76)', 'rgba(243, 239, 232, 0.86)'];
    case 'pill':
      return isDark
        ? ['rgba(24, 30, 44, 0.34)', 'rgba(8, 12, 20, 0.44)']
        : ['rgba(255, 255, 255, 0.38)', 'rgba(245, 241, 235, 0.48)'];
    case 'card':
      return isDark ? DARK_CARD_GRADIENT : LIGHT_CARD_GRADIENT;
    case 'popup':
      if (hasLiveBlur) {
        return isDark
          ? ['rgba(18, 24, 36, 0.32)', 'rgba(9, 13, 22, 0.44)']
          : ['rgba(255, 255, 255, 0.22)', 'rgba(245, 241, 235, 0.34)'];
      }
      return isDark
        ? ['rgba(20, 26, 40, 0.72)', 'rgba(10, 14, 24, 0.80)']
        : ['rgba(255, 254, 251, 0.76)', 'rgba(244, 240, 234, 0.84)'];
    case 'modal':
    default:
      if (hasLiveBlur) {
        return isDark
          ? ['rgba(18, 24, 36, 0.52)', 'rgba(9, 13, 22, 0.64)']
          : ['rgba(255, 255, 255, 0.40)', 'rgba(245, 241, 235, 0.54)'];
      }
      return isDark
        ? ['rgba(20, 26, 40, 0.74)', 'rgba(10, 14, 24, 0.82)']
        : ['rgba(255, 254, 251, 0.80)', 'rgba(244, 240, 234, 0.86)'];
  }
};

export const getLiquidGlassBorderColor = (isDark: boolean): string =>
  isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(29, 27, 24, 0.15)';

export const getLiquidGlassShadowBorderColor = (isDark: boolean): string =>
  isDark ? 'rgba(0, 0, 0, 0.34)' : 'rgba(29, 27, 24, 0.10)';

/**
 * Shared Liquid Glass backdrop matching the floating navigation bar across
 * bars, cards, pills, popups, dialogs, and bottom sheets.
 */
const THREE_STOP_LOCATIONS = [0, 0.45, 1] as const;
const CARD_START = {x: 0.1, y: 0} as const;
const CARD_END = {x: 0.9, y: 1} as const;

export const LiquidGlassBackdrop = React.memo(function LiquidGlassBackdrop({
  isDark,
  variant = 'card',
  blurActive = false,
  blurTarget,
  showTopRim = true,
  topRimInset = 16,
}: {
  isDark: boolean;
  variant?: LiquidGlassVariant;
  blurActive?: boolean;
  blurTarget?: View;
  showTopRim?: boolean;
  topRimInset?: number;
}) {
  const blurTargetRef = useMemo(
    () => (blurTarget ? {current: blurTarget} : undefined),
    [blurTarget],
  );
  const adaptiveLiveBlur = useAdaptivePerformanceStore(
    state => state.policy.enableLiveBlur,
  );
  const canBlur =
    blurActive &&
    adaptiveLiveBlur &&
    Boolean(BlurViewComponent) &&
    (Platform.OS === 'ios' || Boolean(blurTargetRef));
  const gradientColors = useMemo(
    () => getVariantGradient(variant, isDark, canBlur),
    [canBlur, isDark, variant],
  );

  const needsDualGradient =
    canBlur || variant === 'bar' || variant === 'popup' || variant === 'modal';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {canBlur && BlurViewComponent ? (
        <BlurViewComponent
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          tint={
            isDark
              ? 'systemChromeMaterialDark'
              : Platform.OS === 'android'
                ? 'default'
                : 'systemChromeMaterialLight'
          }
          intensity={variant === 'bar' ? (isDark ? 68 : 44) : isDark ? 56 : 38}
          blurReductionFactor={
            Platform.OS === 'android' ? (variant === 'bar' ? 7 : 5) : 3
          }
          blurMethod={blurTargetRef ? 'dimezisBlurView' : undefined}
          blurTarget={blurTargetRef}
        />
      ) : null}
      {LinearGradientComponent ? (
        <>
          <LinearGradientComponent
            pointerEvents="none"
            colors={gradientColors}
            locations={gradientColors.length === 3 ? THREE_STOP_LOCATIONS : undefined}
            start={needsDualGradient ? undefined : CARD_START}
            end={needsDualGradient ? undefined : CARD_END}
            style={StyleSheet.absoluteFill}
          />
          {needsDualGradient ? (
            <LinearGradientComponent
              pointerEvents="none"
              colors={isDark ? DARK_GLASS_SPECULAR : LIGHT_GLASS_SPECULAR}
              locations={[0, 0.45, 1]}
              start={{x: 0.12, y: 0}}
              end={{x: 0.88, y: 1}}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </>
      ) : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, {backgroundColor: gradientColors[0]}]}
        />
      )}
      {showTopRim ? (
        <View
          pointerEvents="none"
          style={{
            backgroundColor: isDark
              ? 'rgba(255, 255, 255, 0.22)'
              : 'rgba(255, 255, 255, 0.88)',
            height: 1,
            left: topRimInset,
            position: 'absolute',
            right: topRimInset,
            top: 0,
          }}
        />
      ) : null}
    </View>
  );
});

/** BottomSheet background component matching AAK Stream Liquid Glass chrome. */
export const LiquidGlassSheetBackground = React.memo(
  function LiquidGlassSheetBackground({style}: {style?: StyleProp<ViewStyle>}) {
    const colors = useM3Colors();
    const {isDark} = getThemeFromColors(colors);

    return (
      <View
        pointerEvents="none"
        style={[
          style,
          {
            backgroundColor: 'transparent',
            borderColor: getLiquidGlassBorderColor(isDark),
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderWidth: StyleSheet.hairlineWidth,
            borderBottomWidth: 0,
            overflow: 'hidden',
          },
        ]}>
        <LiquidGlassBackdrop variant="modal" isDark={isDark} topRimInset={22} />
      </View>
    );
  },
);
