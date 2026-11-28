import React, {useEffect, useMemo, useRef} from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useReducedMotion} from 'react-native-reanimated';
import {useAAKTheme} from '../theme/M3PaletteContext';
import useThemeStore from '../lib/zustand/themeStore';
import useAmbientStore from '../lib/zustand/ambientStore';
import {resolveAmbientAtmosphere} from '../theme/tokens';

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    return `rgba(42, 57, 91, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Full-bleed diffused ambient glow canvas inspired by YouTube Ambient Mode.
 * Uses compositor-friendly multi-stop gradients with slow opacity crossfades
 * instead of per-frame blur filters so scrolling and playback stay fast.
 */
const AmbientBackdrop = React.memo(function AmbientBackdrop({
  overridePrimary,
  overrideSecondary,
  paused = false,
}: {
  overridePrimary?: string;
  overrideSecondary?: string;
  paused?: boolean;
}) {
  const {colorScheme, isDark} = useAAKTheme();
  const seed = useThemeStore(state =>
    state.source === 'custom' ? state.primary : undefined,
  );
  const artworkPrimary = useAmbientStore(state => state.artworkPrimary);
  const artworkSecondary = useAmbientStore(state => state.artworkSecondary);
  const reducedMotion = Boolean(useReducedMotion());

  const targetAtmosphere = useMemo(
    () =>
      resolveAmbientAtmosphere(
        colorScheme,
        seed,
        overridePrimary || artworkPrimary,
        overrideSecondary || artworkSecondary,
      ),
    [
      colorScheme,
      seed,
      overridePrimary,
      artworkPrimary,
      overrideSecondary,
      artworkSecondary,
    ],
  );

  // Maintain previous + current gradient layer to crossfade smoothly when colors shift.
  const prevRef = useRef(targetAtmosphere);
  const currentRef = useRef(targetAtmosphere);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const driftAnim = useRef(new Animated.Value(0)).current;

  if (
    currentRef.current.primaryGlow !== targetAtmosphere.primaryGlow ||
    currentRef.current.secondaryGlow !== targetAtmosphere.secondaryGlow ||
    currentRef.current.base !== targetAtmosphere.base
  ) {
    prevRef.current = currentRef.current;
    currentRef.current = targetAtmosphere;
  }

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: reducedMotion ? 180 : 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [
    targetAtmosphere.primaryGlow,
    targetAtmosphere.secondaryGlow,
    targetAtmosphere.base,
    fadeAnim,
    reducedMotion,
  ]);

  useEffect(() => {
    if (reducedMotion || paused) {
      driftAnim.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(driftAnim, {
          toValue: 1,
          duration: 14000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftAnim, {
          toValue: 0,
          duration: 14000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [driftAnim, paused, reducedMotion]);

  const primaryAlpha = isDark ? 0.38 : 0.56;
  const secondaryAlpha = isDark ? 0.30 : 0.46;
  const accentAlpha = isDark ? 0.24 : 0.38;

  const driftTranslateY = driftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 12],
  });
  const driftTranslateX = driftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, -10],
  });

  const renderWash = (atmo: typeof targetAtmosphere) => (
    <View style={StyleSheet.absoluteFill}>
      {/* Upper diagonal ambient wash matching top bar & hero atmosphere */}
      <LinearGradient
        colors={[
          hexToRgba(atmo.primaryGlow, primaryAlpha),
          hexToRgba(atmo.primaryGlow, primaryAlpha * 0.42),
          hexToRgba(atmo.primaryGlow, 0),
        ]}
        locations={[0, 0.36, 0.78]}
        start={{x: 0.08, y: 0}}
        end={{x: 0.88, y: 0.72}}
        style={StyleSheet.absoluteFill}
      />

      {/* Secondary cross-corner wash for soft depth behind matte surfaces */}
      <LinearGradient
        colors={[
          hexToRgba(atmo.secondaryGlow, 0),
          hexToRgba(atmo.secondaryGlow, secondaryAlpha * 0.52),
          hexToRgba(atmo.secondaryGlow, secondaryAlpha),
          hexToRgba(atmo.secondaryGlow, 0),
        ]}
        locations={[0.14, 0.46, 0.68, 0.96]}
        start={{x: 1, y: 0.15}}
        end={{x: 0.05, y: 0.85}}
        style={StyleSheet.absoluteFill}
      />

      {/* Warm lower rise under floating tab bar */}
      <LinearGradient
        colors={[
          hexToRgba(atmo.accentGlow, 0),
          hexToRgba(atmo.accentGlow, accentAlpha * 0.55),
          hexToRgba(atmo.accentGlow, accentAlpha),
        ]}
        locations={[0.42, 0.74, 1]}
        start={{x: 0.2, y: 0}}
        end={{x: 0.8, y: 1}}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {backgroundColor: targetAtmosphere.base, overflow: 'hidden'},
      ]}>
      <Animated.View
        style={{
          bottom: -24,
          left: -24,
          position: 'absolute',
          right: -24,
          top: -24,
          transform: [
            {translateX: driftTranslateX},
            {translateY: driftTranslateY},
          ],
        }}>
        {renderWash(prevRef.current)}
        <Animated.View style={[StyleSheet.absoluteFill, {opacity: fadeAnim}]}>
          {renderWash(targetAtmosphere)}
        </Animated.View>
      </Animated.View>
    </View>
  );
});

export default AmbientBackdrop;
