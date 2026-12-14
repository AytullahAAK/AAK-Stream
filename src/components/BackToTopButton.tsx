import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  type View,
} from 'react-native';
import ReactNativeHapticFeedback, {
  HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {isTV} from '../lib/tv/constants';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import AppText from './ui/Text';
import {rippleColor} from './ui/rippleColor';
import {useBlurTarget} from './BlurTargetContext';
import {LiquidGlassBackdrop, getLiquidGlassBorderColor} from './ui/LiquidGlassBackdrop';

/** Shared ref-guarded scroll hook so adding BackToTop incurs zero re-renders while scrolling. */
export function useBackToTopControl(threshold = 340) {
  const [showBackToTop, setShowBackToTop] = useState(false);
  const showRef = useRef(false);

  const handleBackToTopScroll = useCallback(
    (offsetY: number) => {
      const next = offsetY > threshold;
      if (next !== showRef.current) {
        showRef.current = next;
        setShowBackToTop(next);
      }
    },
    [threshold],
  );

  return {showBackToTop, handleBackToTopScroll};
}

interface BackToTopButtonProps {
  visible: boolean;
  bottomInset: number;
  blurTarget?: View;
  onPress: () => void;
}

/**
 * Liquid Glass floating "Top" pill rendered across scrollable AAK Stream screens.
 */
const BackToTopButton = ({
  visible,
  bottomInset,
  blurTarget: blurTargetProp,
  onPress,
}: BackToTopButtonProps) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const contextBlurTarget = useBlurTarget();
  const effectiveBlurTarget = blurTargetProp ?? contextBlurTarget;
  const [rendered, setRendered] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.timing(anim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!rendered) return;
    Animated.timing(anim, {
      toValue: 0,
      duration: 140,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({finished}) => {
      if (finished) {
        setRendered(false);
      }
    });
  }, [anim, rendered, visible]);

  if (!rendered || isTV) {
    return null;
  }

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });
  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  const handlePress = () => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger(HapticFeedbackTypes.effectTick, {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    onPress();
  };

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={{
        bottom: Math.max(bottomInset + 16, 20),
        opacity: anim,
        position: 'absolute',
        right: 16,
        transform: [{translateY}, {scale}],
        zIndex: 35,
      }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to top"
        hitSlop={{top: 4, bottom: 4, left: 4, right: 4}}
        onPress={handlePress}
        android_ripple={{
          color: rippleColor(colors.onSurface),
          borderless: false,
        }}
        style={{
          alignItems: 'center',
          backgroundColor: 'transparent',
          borderColor: getLiquidGlassBorderColor(isDark),
          borderRadius: 999,
          borderWidth: StyleSheet.hairlineWidth,
          flexDirection: 'row',
          gap: 6,
          justifyContent: 'center',
          minHeight: 44,
          minWidth: 86,
          overflow: 'hidden',
          paddingHorizontal: 18,
          paddingVertical: 10,
        }}>
        <LiquidGlassBackdrop
          variant="bar"
          blurActive={
            visible && (Platform.OS === 'ios' || Boolean(effectiveBlurTarget))
          }
          blurTarget={effectiveBlurTarget}
          isDark={isDark}
          topRimInset={14}
        />
        <MaterialCommunityIcons
          name="arrow-up"
          size={18}
          color={colors.primary}
        />
        <AppText
          role="labelLargeEmphasized"
          numberOfLines={1}
          style={{color: colors.onSurface, paddingHorizontal: 1}}>
          Top
        </AppText>
      </Pressable>
    </Animated.View>
  );
};

export default BackToTopButton;
