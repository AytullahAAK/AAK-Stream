import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useReducedMotion} from 'react-native-reanimated';
import {useAAKTheme} from '../theme/M3PaletteContext';
import useThemeStore from '../lib/zustand/themeStore';
import useAmbientStore from '../lib/zustand/ambientStore';
import {resolveAmbientAtmosphere, type AmbientAtmosphere} from '../theme/tokens';
import {useAdaptivePerformanceStore} from '../lib/performance/adaptivePerformance';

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

const atmospheresEqual = (a: AmbientAtmosphere, b: AmbientAtmosphere) =>
  a.base === b.base &&
  a.primaryGlow === b.primaryGlow &&
  a.secondaryGlow === b.secondaryGlow &&
  a.accentGlow === b.accentGlow;

const AMBIENT_DURATION_MS = 1500;

/**
 * Full-bleed diffused ambient glow canvas that slowly and smoothly shifts
 * color with active artwork or theme seed over ~1.5s without 1-frame snaps.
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

  const [layerPair, setLayerPair] = useState<{
    base: AmbientAtmosphere;
    next: AmbientAtmosphere | null;
  }>(() => ({base: targetAtmosphere, next: null}));
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pairRef = useRef(layerPair);

  useEffect(() => {
    pairRef.current = layerPair;
  }, [layerPair]);

  const adaptiveAmbientAnim = useAdaptivePerformanceStore(
    state => state.policy.enableAmbientAnimation,
  );
  const effectivePaused = paused || !adaptiveAmbientAnim;

  useEffect(() => {
    if (effectivePaused) {
      fadeAnim.stopAnimation();
      return;
    }
    const activeTarget = pairRef.current.next ?? pairRef.current.base;
    if (atmospheresEqual(activeTarget, targetAtmosphere)) {
      return;
    }

    fadeAnim.stopAnimation();
    fadeAnim.setValue(0);
    setLayerPair({base: activeTarget, next: targetAtmosphere});

    const anim = Animated.timing(fadeAnim, {
      toValue: 1,
      duration: reducedMotion ? 180 : AMBIENT_DURATION_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({finished}) => {
      if (finished) {
        setLayerPair({base: targetAtmosphere, next: null});
      }
    });

    return () => {
      anim.stop();
    };
  }, [fadeAnim, effectivePaused, reducedMotion, targetAtmosphere]);

  const primaryAlpha = isDark ? 0.42 : 0.36;
  const secondaryAlpha = isDark ? 0.32 : 0.26;
  const accentAlpha = isDark ? 0.26 : 0.20;

  const renderWash = (atmo: AmbientAtmosphere) => (
    <View style={[StyleSheet.absoluteFill, {backgroundColor: atmo.base}]}>
      <LinearGradient
        colors={[
          hexToRgba(atmo.primaryGlow, primaryAlpha),
          hexToRgba(atmo.secondaryGlow, secondaryAlpha),
          hexToRgba(atmo.accentGlow, accentAlpha),
        ]}
        locations={[0, 0.52, 1]}
        start={{x: 0.08, y: 0}}
        end={{x: 0.92, y: 0.95}}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[
          hexToRgba(atmo.secondaryGlow, secondaryAlpha * 0.65),
          'rgba(0,0,0,0)',
          hexToRgba(atmo.primaryGlow, primaryAlpha * 0.45),
        ]}
        locations={[0, 0.5, 1]}
        start={{x: 1, y: 0.08}}
        end={{x: 0, y: 0.92}}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {backgroundColor: layerPair.base.base, overflow: 'hidden'},
      ]}>
      {renderWash(layerPair.base)}
      {layerPair.next ? (
        <Animated.View style={[StyleSheet.absoluteFill, {opacity: fadeAnim}]}>
          {renderWash(layerPair.next)}
        </Animated.View>
      ) : null}
    </View>
  );
});

export default AmbientBackdrop;
