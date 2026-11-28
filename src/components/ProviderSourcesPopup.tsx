import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {BlurView} from 'expo-blur';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {ProviderExtension} from '../lib/storage/extensionStorage';
import {isTV} from '../lib/tv';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {useFloatingTabBarInset} from './navigation/FloatingTabBarInsetContext';
import ProviderDrawer from './ProviderDrawer';

interface ProviderSourcesPopupProps {
  visible: boolean;
  blurTarget?: React.RefObject<View | null>;
  onClose: () => void;
  onSelectProvider?: (provider: ProviderExtension) => void;
  onTransitionStart?: () => void;
  onTransitionEnd?: (closing: boolean) => void;
}

const DARK_POPUP_GRADIENT = [
  'rgba(24, 30, 44, 0.36)',
  'rgba(15, 19, 28, 0.52)',
];
const LIGHT_POPUP_GRADIENT = [
  'rgba(255, 252, 247, 0.30)',
  'rgba(239, 232, 221, 0.44)',
];

// Same fluid Dynamic Island spring curve used symmetrically for both expand and collapse.
const WATER_DROP_SPRING = {
  damping: 18,
  mass: 0.82,
  restDisplacementThreshold: 0.015,
  restSpeedThreshold: 0.08,
  stiffness: 230,
} as const;

/**
 * Fully blurred frosted-glass Content Sources popup anchored on the top
 * AAK STREAM pill with symmetric Dynamic Island water-drop open & collapse.
 */
const ProviderSourcesPopup = ({
  visible,
  blurTarget,
  onClose,
  onSelectProvider,
  onTransitionStart,
  onTransitionEnd,
}: ProviderSourcesPopupProps) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const transitionIdRef = useRef(0);
  const progress = useSharedValue(visible ? 1 : 0);
  const startRef = useRef(onTransitionStart);
  const endRef = useRef(onTransitionEnd);
  startRef.current = onTransitionStart;
  endRef.current = onTransitionEnd;

  const finishTransition = useCallback((closing: boolean, id: number) => {
    if (id !== transitionIdRef.current) {
      return;
    }
    if (closing) {
      mountedRef.current = false;
      setMounted(false);
    }
    endRef.current?.(closing);
  }, []);

  useEffect(() => {
    if (visible) {
      transitionIdRef.current += 1;
      const id = transitionIdRef.current;
      startRef.current?.();
      if (!mountedRef.current) {
        progress.value = 0;
        mountedRef.current = true;
        setMounted(true);
        const rafId = requestAnimationFrame(() => {
          if (transitionIdRef.current !== id) {
            return;
          }
          progress.value = withSpring(1, WATER_DROP_SPRING, finished => {
            if (finished) {
              runOnJS(finishTransition)(false, id);
            }
          });
        });
        return () => cancelAnimationFrame(rafId);
      }
      progress.value = withSpring(1, WATER_DROP_SPRING, finished => {
        if (finished) {
          runOnJS(finishTransition)(false, id);
        }
      });
      return;
    }
    if (!mountedRef.current) {
      return;
    }
    transitionIdRef.current += 1;
    const id = transitionIdRef.current;
    startRef.current?.();
    progress.value = withSpring(0, WATER_DROP_SPRING, finished => {
      if (finished) {
        runOnJS(finishTransition)(true, id);
      }
    });
  }, [finishTransition, progress, visible]);

  const cardWidth = isTV ? 380 : Math.min(windowWidth - 36, 368);
  // Matches Hero's centered top pill (~30dp high inside the 44dp header row at insets.top + 6).
  const pillTop = isTV ? 28 : insets.top + 13;
  const expandedTop = isTV ? 24 : insets.top + 8;
  const bottomReserved = isTV ? 48 : floatingTabBarInset + 20;
  const maxHeight = Math.min(
    isTV ? windowHeight * 0.78 : windowHeight - expandedTop - bottomReserved - 24,
    540,
  );
  const pillWidth = isTV ? 210 : Math.min(cardWidth * 0.56, 198);
  const pillHeight = isTV ? 38 : 30;
  const useAndroidBlur = Boolean(blurTarget?.current);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const dropContainerStyle = useAnimatedStyle(() => {
    const t = progress.value;
    const bounceExtrapolation = {
      extrapolateLeft: Extrapolation.CLAMP,
      extrapolateRight: Extrapolation.EXTEND,
    };
    // Slight initial neck/width bloom before vertical expansion produces the liquid water-drop feel.
    const width = Math.max(
      140,
      interpolate(
        t,
        [0, 0.3, 1],
        [pillWidth, pillWidth + (cardWidth - pillWidth) * 0.62, cardWidth],
        bounceExtrapolation,
      ),
    );
    const height = Math.max(
      24,
      interpolate(
        t,
        [0, 0.25, 1],
        [pillHeight, pillHeight + (maxHeight - pillHeight) * 0.22, maxHeight],
        bounceExtrapolation,
      ),
    );
    const top = interpolate(t, [0, 1], [pillTop, expandedTop], bounceExtrapolation);
    const borderRadius = Math.max(
      12,
      interpolate(t, [0, 0.35, 1], [pillHeight / 2, 26, 30], bounceExtrapolation),
    );
    const opacity = interpolate(
      t,
      [0, 0.08, 1],
      [0, 1, 1],
      Extrapolation.CLAMP,
    );

    return {
      borderRadius,
      height,
      opacity,
      top,
      width,
    };
  });

  const contentAnimatedStyle = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: interpolate(t, [0.24, 0.78, 1], [0, 0.9, 1], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(t, [0, 1], [0.92, 1], Extrapolation.CLAMP),
        },
        {
          translateY: interpolate(t, [0, 1], [-12, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  if (!mounted) {
    return null;
  }

  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: 'center',
          zIndex: 60,
        },
      ]}>
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
        {(Platform.OS === 'ios' || useAndroidBlur) && (
          <BlurView
            style={StyleSheet.absoluteFill}
            tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
            intensity={isDark ? 44 : 48}
            blurReductionFactor={3.2}
            blurMethod={useAndroidBlur ? 'dimezisBlurView' : undefined}
            blurTarget={blurTarget}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss content sources popup"
          focusable={false}
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? 'rgba(7, 10, 16, 0.34)'
                : 'rgba(29, 27, 24, 0.14)',
            },
          ]}
        />
      </Animated.View>

      <Animated.View
        style={[
          {
            alignItems: 'center',
            backgroundColor: 'transparent',
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.24)'
              : 'rgba(255, 255, 255, 0.72)',
            borderWidth: 1,
            elevation: 22,
            overflow: 'hidden',
            position: 'absolute',
            shadowColor: '#000000',
            shadowOffset: {width: 0, height: 18},
            shadowOpacity: isDark ? 0.45 : 0.18,
            shadowRadius: 30,
          },
          dropContainerStyle,
        ]}>
        {(Platform.OS === 'ios' || useAndroidBlur) && (
          <BlurView
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            tint={
              isDark
                ? 'systemUltraThinMaterialDark'
                : 'systemUltraThinMaterialLight'
            }
            intensity={isDark ? 92 : 96}
            blurReductionFactor={2}
            blurMethod={useAndroidBlur ? 'dimezisBlurView' : undefined}
            blurTarget={blurTarget}
          />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={isDark ? DARK_POPUP_GRADIENT : LIGHT_POPUP_GRADIENT}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          style={[
            {
              height: maxHeight,
              width: cardWidth,
            },
            contentAnimatedStyle,
          ]}>
          <ProviderDrawer
            floating
            isOpen={visible}
            onClose={onClose}
            onSelectProvider={onSelectProvider}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
};

export default ProviderSourcesPopup;
