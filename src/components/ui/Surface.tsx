import React from 'react';
import {StyleSheet, View, ViewProps} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {AAK_RADII, getThemeFromColors} from '../../theme/tokens';
import {isTV} from '../../lib/tv';
import {LiquidGlassBackdrop, getLiquidGlassBorderColor} from './LiquidGlassBackdrop';

type SurfaceLevel = 'lowest' | 'low' | 'default' | 'high' | 'highest';

interface SurfaceProps extends ViewProps {
  level?: SurfaceLevel;
  outlined?: boolean;
  translucent?: boolean;
}

/**
 * Liquid Glass frosted tonal surface container matching the floating navigation bar.
 * Uses translucent frosted glass, diagonal specular sheen, and top rim over AmbientBackdrop.
 */
const Surface = ({
  level = 'default',
  outlined = true,
  translucent = true,
  style,
  children,
  ...props
}: SurfaceProps) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const defaultRadius = isTV ? AAK_RADII.xl : 22;
  const flatStyle = style ? StyleSheet.flatten(style) : undefined;
  const topLeftRadius =
    typeof flatStyle?.borderTopLeftRadius === 'number'
      ? flatStyle.borderTopLeftRadius
      : typeof flatStyle?.borderRadius === 'number'
        ? flatStyle.borderRadius
        : defaultRadius;

  const opaqueBackgrounds: Record<SurfaceLevel, string> = {
    lowest: colors.surfaceContainerLowest,
    low: colors.surfaceContainerLow,
    default: colors.surfaceContainer,
    high: colors.surfaceContainerHigh,
    highest: colors.surfaceContainerHighest,
  };

  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: translucent ? 'transparent' : opaqueBackgrounds[level],
          borderRadius: defaultRadius,
          borderWidth: outlined ? StyleSheet.hairlineWidth : 0,
          borderColor: outlined
            ? translucent
              ? getLiquidGlassBorderColor(isDark)
              : colors.outlineVariant
            : 'transparent',
          overflow: 'hidden',
        },
        style,
      ]}>
      {translucent ? (
        <LiquidGlassBackdrop
          variant={level === 'high' || level === 'highest' ? 'popup' : 'card'}
          isDark={isDark}
          showTopRim={topLeftRadius > 0}
          topRimInset={14}
        />
      ) : null}
      {children}
    </View>
  );
};

export default Surface;
