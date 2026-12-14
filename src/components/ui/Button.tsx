import React, {ReactNode} from 'react';
import {ColorValue, Pressable, StyleSheet, View, ViewStyle} from 'react-native';
import AppText from './Text';
import {rippleColor} from './rippleColor';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {isTV} from '../../lib/tv';
import {useResponsiveLayout} from '../../lib/layout/responsive';
import {TVFocusable} from '../tv/TVFocusable';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';

type ButtonVariant =
  | 'filled'
  | 'tonal'
  | 'outlined'
  | 'text'
  | 'destructive'
  | 'white';

interface ButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  compact?: boolean;
  disabled?: boolean | null;
  onPress?: () => void;
  style?: ViewStyle;
  testID?: string;
  containerColor?: ColorValue;
  contentColor?: ColorValue;
  hasTVPreferredFocus?: boolean;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  onLayout?: (event: any) => void;
}

const Button = React.forwardRef<View, ButtonProps>(({
  children,
  variant = 'filled',
  compact = false,
  disabled,
  onPress,
  style,
  testID,
  containerColor,
  contentColor,
  hasTVPreferredFocus,
  nextFocusUp,
  nextFocusDown,
  nextFocusLeft,
  nextFocusRight,
  onLayout,
}: ButtonProps, ref) => {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const tvFocusBorderColor = useTVFocusBorderColor();
  // Declared before the TV early return so hook order never depends on a
  // branch (React Compiler skips components that call hooks conditionally).
  const [tvFocused, setTvFocused] = React.useState(false);
  const [pressed, setPressed] = React.useState(false);
  const {uiScale} = useResponsiveLayout(isTV);
  const scaledMinHeight = Math.round((compact ? 40 : 48) * uiScale);
  const scaledMinWidth = Math.round((compact ? 64 : 80) * uiScale);
  const scaledPadX = Math.round((compact ? 16 : 24) * uiScale);
  const scaledPadY = Math.round((compact ? 8 : 12) * uiScale);
  const scaledFontSize = Math.round((compact ? 13.5 : 15) * uiScale * 10) / 10;
  const variantColors =
    variant === 'destructive'
      ? {containerColor: colors.error, contentColor: colors.onError}
      : variant === 'white'
        ? {containerColor: '#FFFFFF', contentColor: '#211F1E'}
        : variant === 'filled'
          ? {containerColor: colors.primary, contentColor: colors.onPrimary}
          : variant === 'tonal'
            ? {
                containerColor: colors.secondaryContainer,
                contentColor: colors.onSecondaryContainer,
              }
            : {contentColor: colors.primary};
  const buttonColors = {
    ...variantColors,
    ...(containerColor ? {containerColor} : {}),
    ...(contentColor ? {contentColor} : {}),
  };

  if (isTV) {
    return (
      <TVFocusable
        ref={ref}
        onLayout={onLayout}
        hasTVPreferredFocus={hasTVPreferredFocus}
        nextFocusUp={nextFocusUp}
        nextFocusDown={nextFocusDown}
        nextFocusLeft={nextFocusLeft}
        nextFocusRight={nextFocusRight}
        onPress={onPress}
        disabled={Boolean(disabled)}
        borderRadius={compact ? 20 : 24}
        focusScale={1.05}
        testID={testID}
        accessibilityRole="button"
        style={{
          alignItems: 'center',
          backgroundColor: buttonColors.containerColor ?? 'transparent',
          borderColor:
            variant === 'outlined' ? String(buttonColors.contentColor) : 'transparent',
          borderRadius: compact ? 20 : 24,
          borderWidth: variant === 'outlined' ? 1.5 : 0,
          justifyContent: 'center',
          minHeight: compact ? 40 : 48,
          minWidth: compact ? 64 : 80,
          opacity: disabled ? 0.4 : 1,
          paddingHorizontal: compact ? 16 : 24,
          paddingVertical: compact ? 8 : 12,
        }}>
        {typeof children === 'string' ? (
          <AppText
            role="labelLargeEmphasized"
            style={{
              color: String(buttonColors.contentColor),
              fontSize: compact ? 13 : 15,
              paddingHorizontal: 1,
            }}>
            {children}
          </AppText>
        ) : (
          children
        )}
      </TVFocusable>
    );
  }


  const pillBackground =
    variant === 'outlined' || variant === 'text'
      ? 'transparent'
      : buttonColors.containerColor ?? 'transparent';
  const pillBorderWidth =
    variant === 'outlined'
      ? 1.5
      : variant === 'filled' || variant === 'tonal' || variant === 'white'
        ? StyleSheet.hairlineWidth
        : 0;
  const pillBorderColor =
    variant === 'outlined'
      ? String(buttonColors.contentColor)
      : isDark
        ? 'rgba(255, 255, 255, 0.18)'
        : 'rgba(29, 27, 24, 0.14)';

  return (
    <View
      onLayout={onLayout}
      style={[
        {
          alignSelf: 'flex-start',
          borderRadius: 999,
          overflow: 'hidden',
          position: 'relative',
          borderWidth: tvFocused ? 2.5 : 0,
          borderColor: tvFocused ? tvFocusBorderColor : 'transparent',
          transform: [{scale: tvFocused ? 1.06 : 1}],
        },
        style,
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{disabled: Boolean(disabled)}}
        disabled={Boolean(disabled)}
        focusable={!disabled}
        isTVSelectable={!disabled}
        onFocus={() => setTvFocused(true)}
        onBlur={() => setTvFocused(false)}
        onPressIn={() => {
          if (!disabled) setPressed(true);
        }}
        onPressOut={() => setPressed(false)}
        hitSlop={6}
        onPress={onPress}
        testID={testID}
        style={{
          alignItems: 'center',
          backgroundColor: pillBackground,
          borderColor: pillBorderColor,
          borderRadius: 999,
          borderWidth: pillBorderWidth,
          flexDirection: 'row',
          gap: 6,
          justifyContent: 'center',
          minHeight: scaledMinHeight,
          minWidth: scaledMinWidth,
          opacity: disabled ? 0.4 : pressed ? 0.84 : 1,
          overflow: 'hidden',
          paddingHorizontal: scaledPadX,
          paddingVertical: scaledPadY,
        }}>
        {typeof children === 'string' ? (
          <AppText
            role="labelLargeEmphasized"
            numberOfLines={1}
            style={{
              color: String(buttonColors.contentColor),
              fontSize: scaledFontSize,
              paddingHorizontal: 2,
            }}>
            {children}
          </AppText>
        ) : (
          children
        )}
      </Pressable>
    </View>
  );
});

export default Button;
