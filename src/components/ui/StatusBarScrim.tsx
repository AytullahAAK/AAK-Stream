import React, {useEffect, useRef} from 'react';
import {Animated, Platform, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {BlurView} from 'expo-blur';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';

/**
 * Smooth, feathered Android status-bar integration scrim.
 * Replaces solid top bands with a multi-stop translucent gradient (plus soft
 * blur on scroll) so the status bar blends with the ambient theme canvas.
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
  const {glass, isDark} = getThemeFromColors(colors);
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [opacity, visible]);

  if (insets.top <= 0) {
    return null;
  }

  const scrimHeight = insets.top + 18;
  const topColor = ambientTint || glass.fillStrong;
  const midColor = isDark
    ? 'rgba(15, 19, 28, 0.56)'
    : 'rgba(239, 233, 223, 0.68)';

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
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={isDark ? 45 : 55}
          tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <LinearGradient
        colors={[topColor, midColor, 'rgba(0, 0, 0, 0)']}
        locations={[0, 0.62, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={{
          bottom: 18,
          height: StyleSheet.hairlineWidth,
          left: 0,
          opacity: 0.35,
          position: 'absolute',
          right: 0,
        }}
      />
    </Animated.View>
  );
};

export default StatusBarScrim;
