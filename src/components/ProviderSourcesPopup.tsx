import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {useBlurTarget} from './BlurTargetContext';
import {getThemeFromColors} from '../theme/tokens';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from './ui/LiquidGlassBackdrop';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  MOTION_DURATIONS,
  MOTION_SPRINGS,
} from '../lib/motion/motionSystem';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {ProviderExtension} from '../lib/storage/extensionStorage';
import {getAdaptiveModalSize} from '../lib/layout/responsive';
import {isTV} from '../lib/tv';
import {useM3Colors} from '../theme/M3PaletteContext';
import {useFloatingTabBarInset} from './navigation/FloatingTabBarInsetContext';
import ProviderDrawer from './ProviderDrawer';

interface ProviderSourcesPopupProps {
  visible: boolean;
  prewarmed?: boolean;
  blurTarget?: View | React.RefObject<View | null> | null;
  onClose: () => void;
  onSelectProvider?: (provider: ProviderExtension) => void;
  onTransitionStart?: () => void;
  onTransitionEnd?: (closing: boolean) => void;
}

const POPUP_OPEN_MS = 155;
const POPUP_CLOSE_MS = 115;

/**
 * Stock Material 3 Content Sources menu popup anchored on the Home top bar.
 * Stays pre-warmed in the view tree once Home idles so opening renders on Frame 1
 * using GPU-only transform + opacity transitions.
 */
const ProviderSourcesPopup = ({
  visible,
  prewarmed = false,
  blurTarget: _blurTarget,
  onClose,
  onSelectProvider,
  onTransitionStart,
  onTransitionEnd,
}: ProviderSourcesPopupProps) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const blurTarget = useBlurTarget();
  const effectiveBlurTarget =
    _blurTarget && 'current' in _blurTarget
      ? _blurTarget.current ?? blurTarget
      : _blurTarget ?? blurTarget;
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const [mounted, setMounted] = useState(() => visible || prewarmed);
  const [blurSettled, setBlurSettled] = useState(visible);
  const mountedRef = useRef(visible || prewarmed);
  const transitionIdRef = useRef(0);
  const progress = useSharedValue(visible ? 1 : 0);
  const startRef = useRef(onTransitionStart);
  const endRef = useRef(onTransitionEnd);

  useEffect(() => {
    startRef.current = onTransitionStart;
    endRef.current = onTransitionEnd;
  }, [onTransitionEnd, onTransitionStart]);

  useEffect(() => {
    if (prewarmed && !mountedRef.current) {
      mountedRef.current = true;
      setMounted(true);
    }
  }, [prewarmed]);

  const finishTransition = useCallback((closing: boolean, id: number) => {
    if (id !== transitionIdRef.current) {
      return;
    }
    if (!closing) {
      setBlurSettled(true);
    }
    endRef.current?.(closing);
  }, []);

  useEffect(() => {
    const animateTo = (target: number, closing: boolean, id: number) => {
      if (reducedMotion) {
        progress.value = withTiming(
          target,
          {duration: MOTION_DURATIONS.reduced, easing: Easing.out(Easing.cubic)},
          finished => {
            if (finished) {
              runOnJS(finishTransition)(closing, id);
            }
          },
        );
        return;
      }
      progress.value = withTiming(
        target,
        {
          duration: closing ? POPUP_CLOSE_MS : POPUP_OPEN_MS,
          easing: Easing.out(Easing.cubic),
        },
        finished => {
          if (finished) {
            runOnJS(finishTransition)(closing, id);
          }
        },
      );
    };

    if (visible) {
      transitionIdRef.current += 1;
      const id = transitionIdRef.current;
      startRef.current?.();
      if (!mountedRef.current) {
        progress.value = 0;
        mountedRef.current = true;
        setMounted(true);
      }
      animateTo(1, false, id);
      return;
    }
    if (!mountedRef.current) {
      return;
    }
    setBlurSettled(false);
    transitionIdRef.current += 1;
    const id = transitionIdRef.current;
    if (progress.value > 0) {
      startRef.current?.();
      animateTo(0, true, id);
    } else {
      finishTransition(true, id);
    }
  }, [finishTransition, progress, reducedMotion, visible]);

  const expandedTop = isTV ? 24 : insets.top + 8;
  const bottomReserved = isTV ? 48 : floatingTabBarInset + 20;
  const {width: cardWidth, maxHeight} = getAdaptiveModalSize(
    windowWidth,
    windowHeight,
    isTV ? 380 : 388,
    isTV ? Math.max(360, Math.round(windowHeight * 0.78)) : 560,
    36,
    expandedTop + bottomReserved + 16,
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const dropContainerStyle = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: t,
      transform: [
        {
          translateY: interpolate(
            t,
            [0, 1],
            [-14, 0],
            Extrapolation.CLAMP,
          ),
        },
        {
          scale: interpolate(
            t,
            [0, 1],
            [0.95, 1],
            Extrapolation.CLAMP,
          ),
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
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        styles.rootOverlay,
      ]}>
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFill, backdropStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss content sources popup"
          focusable={false}
          disabled={!visible}
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            {backgroundColor: 'rgba(0, 0, 0, 0.48)'},
          ]}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.popupCard,
          {
            backgroundColor: 'transparent',
            top: expandedTop,
            width: cardWidth,
            height: maxHeight,
            borderColor: getLiquidGlassBorderColor(isDark),
          },
          dropContainerStyle,
        ]}>
        <LiquidGlassBackdrop
          variant="popup"
          blurActive={
            visible &&
            blurSettled &&
            (Platform.OS === 'ios' || Boolean(effectiveBlurTarget))
          }
          blurTarget={effectiveBlurTarget}
          isDark={isDark}
          topRimInset={20}
        />
        <View
          style={{
            height: maxHeight,
            width: cardWidth,
          }}>
          <ProviderDrawer
            floating
            isOpen={visible}
            onClose={onClose}
            onSelectProvider={onSelectProvider}
          />
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  rootOverlay: {
    alignItems: 'center',
    zIndex: 60,
  },
  popupCard: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'absolute',
  },
});

export default React.memo(ProviderSourcesPopup);
