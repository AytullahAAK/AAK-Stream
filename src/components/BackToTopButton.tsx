import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import ReactNativeHapticFeedback, {
  HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {isTV} from '../lib/tv/constants';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import AppText from './ui/Text';

interface BackToTopButtonProps {
  visible: boolean;
  bottomInset: number;
  onPress: () => void;
}

/**
 * Floating ambient glass pill on Home that smoothly scrolls back to top once
 * the user scrolls past the hero fold.
 */
const BackToTopButton = ({
  visible,
  bottomInset,
  onPress,
}: BackToTopButtonProps) => {
  const colors = useM3Colors();
  const {glass, isDark} = getThemeFromColors(colors);
  const [rendered, setRendered] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.timing(anim, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!rendered) return;
    Animated.timing(anim, {
      toValue: 0,
      duration: 160,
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
    outputRange: [14, 0],
  });
  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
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
        bottom: Math.max(bottomInset + 16, 88),
        opacity: anim,
        position: 'absolute',
        right: 18,
        transform: [{translateY}, {scale}],
        zIndex: 35,
      }}>
      <TouchableOpacity
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel="Back to top"
        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
        onPress={handlePress}
        style={{
          alignItems: 'center',
          backgroundColor: glass.fillStrong,
          borderColor: glass.borderStrong,
          borderRadius: 999,
          borderWidth: 1,
          elevation: Platform.OS === 'android' ? 8 : 0,
          flexDirection: 'row',
          gap: 6,
          paddingHorizontal: 14,
          paddingVertical: 10,
          shadowColor: '#000000',
          shadowOffset: {width: 0, height: 8},
          shadowOpacity: isDark ? 0.36 : 0.14,
          shadowRadius: 16,
        }}>
        <MaterialCommunityIcons
          name="arrow-up"
          size={17}
          color={colors.primary}
        />
        <AppText
          role="labelMediumEmphasized"
          style={{color: colors.onSurface, fontWeight: '700'}}>
          Top
        </AppText>
      </TouchableOpacity>
    </Animated.View>
  );
};

export default BackToTopButton;
