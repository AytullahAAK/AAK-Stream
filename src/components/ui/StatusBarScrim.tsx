import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, StyleSheet} from 'react-native';
import {SmoothCrossfadeGradient} from './SmoothCrossfadeGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import useAmbientStore from '../../lib/zustand/ambientStore';
import useThemeStore from '../../lib/zustand/themeStore';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  resolveAmbientAtmosphere,
  resolveAmbientSeamColor,
  withHexAlpha,
} from '../../theme/tokens';

/**
 * Compact edge-to-edge status-bar scrim that hugs only the system status bar
 * and blends cleanly with the live AmbientBackdrop without cutting below.
 */
const StatusBarScrim = ({
  visible,
  ambientTint,
}: {
  visible: boolean;
  ambientTint?: string;
}) => {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const {colorScheme, isDark} = useAAKTheme();
  const seed = useThemeStore(state =>
    state.source === 'custom' ? state.primary : undefined,
  );
  const artworkPrimary = useAmbientStore(state => state.artworkPrimary);
  const artworkSecondary = useAmbientStore(state => state.artworkSecondary);
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  const autoTopColor = useMemo(() => {
    const atmosphere = resolveAmbientAtmosphere(
      colorScheme,
      seed,
      artworkPrimary,
      artworkSecondary,
    );
    return resolveAmbientSeamColor(atmosphere, isDark, 0.04);
  }, [colorScheme, seed, artworkPrimary, artworkSecondary, isDark]);

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [opacity, visible]);

  if (insets.top <= 0) {
    return null;
  }

  const scrimHeight = insets.top + 4;
  const resolvedTint = ambientTint || autoTopColor || colors.background;
  const isHex = /^#[0-9a-f]{6}$/i.test(resolvedTint.trim());
  const topStrong = isHex ? withHexAlpha(resolvedTint, 0.88) : resolvedTint;
  const topMid = isHex ? withHexAlpha(resolvedTint, 0.42) : resolvedTint;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        height: scrimHeight,
        left: 0,
        opacity,
        position: 'absolute',
        right: 0,
        top: 0,
        zIndex: 1000,
      }}>
      <SmoothCrossfadeGradient
        colors={[topStrong, topMid, 'rgba(0, 0, 0, 0)']}
        locations={[0, 0.56, 1]}
        durationMs={1500}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
};

export default StatusBarScrim;
