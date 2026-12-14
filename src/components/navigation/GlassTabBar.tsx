import React, {useCallback, useEffect, useState} from 'react';
import {GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  I18nManager,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  GLASS_BAR_BOTTOM_MARGIN,
  GLASS_BAR_HEIGHT_COMPACT,
  GLASS_BAR_HEIGHT_WITH_LABELS,
  GLASS_BAR_MIN_BOTTOM_INSET,
  GLASS_BAR_PADDING,
} from './FloatingTabBarInsetContext';
import {GlassTabBarItem, type GlassTabItem} from './GlassTabBarItem';
import {useGlassTabBarGesture} from './useGlassTabBarGesture';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import {getAdaptiveTabBarWidth} from '../../lib/layout/responsive';
import {useBlurTarget} from '../BlurTargetContext';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
  getLiquidGlassShadowBorderColor,
} from '../ui/LiquidGlassBackdrop';

export type {GlassTabItem};

interface GlassTabBarProps {
  items: GlassTabItem[];
  selectedIndex: number;
  showLabels: boolean;
  hideOnKeyboard?: boolean;
  hidden?: boolean;
  blurTarget?: View;
  onSelect: (index: number, options?: {skipHaptic?: boolean}) => boolean;
}

const SUBPAGE_TRANSITION_MS = 130;

export const GlassTabBar = React.memo(function GlassTabBar({
  items,
  selectedIndex,
  showLabels,
  hideOnKeyboard = false,
  hidden = false,
  blurTarget,
  onSelect,
}: GlassTabBarProps) {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const contextBlurTarget = useBlurTarget();
  const effectiveBlurTarget = blurTarget ?? contextBlurTarget;
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const reducedMotion = Boolean(useReducedMotion());
  const rtl = I18nManager.isRTL;
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [blurActive, setBlurActive] = useState(!hidden);

  useEffect(() => {
    if (!hideOnKeyboard) {
      setKeyboardVisible(false);
      return;
    }
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [hideOnKeyboard]);

  const hideProgress = useSharedValue(hidden ? 1 : 0);

  useEffect(() => {
    // Pause live BlurTargetView sampling immediately when navigating to a subpage
    // so Android HWUI avoids re-capturing mid-transition screen slides.
    setBlurActive(!hidden);
    if (reducedMotion) {
      hideProgress.set(hidden ? 1 : 0);
      return;
    }
    hideProgress.set(
      withTiming(hidden ? 1 : 0, {
        duration: SUBPAGE_TRANSITION_MS,
        easing: Easing.inOut(Easing.cubic),
      }),
    );
  }, [hidden, hideProgress, reducedMotion]);

  const subpageStyle = useAnimatedStyle(() => {
    const progress = hideProgress.get();
    const offset = progress * 22;
    return {
      opacity: 1 - progress,
      transform: [{translateY: offset === 0 ? 0 : offset}],
    };
  });

  const {barWidth, position, gesture, lens, pressHighlight, handleBarLayout} =
    useGlassTabBarGesture({
      itemCount: items.length,
      selectedIndex,
      reducedMotion,
      rtl,
      hidden,
      onSelect,
    });

  const onBarLayout = useCallback(
    (event: LayoutChangeEvent) => {
      handleBarLayout(event.nativeEvent.layout.width);
    },
    [handleBarLayout],
  );

  if (hideOnKeyboard && keyboardVisible) {
    return null;
  }

  const pillHeight = showLabels
    ? GLASS_BAR_HEIGHT_WITH_LABELS
    : GLASS_BAR_HEIGHT_COMPACT;
  const pillRadius = pillHeight / 2;
  const selectionRadius = showLabels ? 28 : 22;
  const compactText = items.length >= 5;
  const sidePadding = 16;
  const horizontalInsetLeft = Math.max(insets.left, sidePadding);
  const horizontalInsetRight = Math.max(insets.right, sidePadding);
  const targetBarWidth = getAdaptiveTabBarWidth(
    windowWidth,
    items.length,
    GLASS_BAR_PADDING,
    horizontalInsetLeft,
    horizontalInsetRight,
  );
  const tabWidth =
    barWidth > 0
      ? Math.max(0, barWidth - GLASS_BAR_PADDING * 2) /
        Math.max(1, items.length)
      : 0;

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[
        styles.overlay,
        {
          paddingBottom:
            Math.max(insets.bottom, GLASS_BAR_MIN_BOTTOM_INSET) +
            GLASS_BAR_BOTTOM_MARGIN,
          paddingLeft: horizontalInsetLeft,
          paddingRight: horizontalInsetRight,
        },
        subpageStyle,
      ]}>
      <View
        style={[
          styles.shadowShell,
          {
            borderRadius: pillRadius,
            borderColor: getLiquidGlassShadowBorderColor(isDark),
            borderWidth: StyleSheet.hairlineWidth,
            width: targetBarWidth,
          },
        ]}>
        <GestureDetector gesture={gesture}>
          <View
            onLayout={onBarLayout}
            style={[
              styles.glassBar,
              {
                height: pillHeight,
                borderRadius: pillRadius,
                borderColor: getLiquidGlassBorderColor(isDark),
                paddingHorizontal: GLASS_BAR_PADDING,
                backgroundColor: 'transparent',
              },
            ]}>
            <LiquidGlassBackdrop
              variant="bar"
              blurActive={blurActive}
              blurTarget={effectiveBlurTarget}
              isDark={isDark}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.glassSelection,
                {
                  backgroundColor: glass.selectionFill,
                  borderColor: glass.border,
                  width: tabWidth,
                  borderRadius: selectionRadius,
                },
                lens,
              ]}>
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  styles.glassSelectionHighlight,
                  {
                    backgroundColor: glass.selectionHighlight,
                    borderColor: glass.borderStrong,
                    borderRadius: selectionRadius,
                  },
                  pressHighlight,
                ]}
              />
            </Animated.View>
            {items.map((item, index) => (
              <GlassTabBarItem
                key={item.key}
                item={item}
                index={index}
                isFocused={index === selectedIndex}
                showLabels={showLabels}
                compactText={compactText}
                position={position}
                onSelect={onSelect}
              />
            ))}
          </View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  shadowShell: {
    maxWidth: '100%',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 14,
  },
  glassBar: {
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  glassSelection: {
    position: 'absolute',
    top: GLASS_BAR_PADDING,
    bottom: GLASS_BAR_PADDING,
    start: GLASS_BAR_PADDING,
    borderWidth: StyleSheet.hairlineWidth,
  },
  glassSelectionHighlight: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
