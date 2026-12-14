import React, {useMemo} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {BlurView} from 'expo-blur';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from './Text';
import {rippleColor} from './rippleColor';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import {useBlurTarget} from '../BlurTargetContext';
import {useAdaptivePerformanceStore} from '../../lib/performance/adaptivePerformance';
import {
  LiquidGlassBackdrop,
  LiquidGlassSheetBackground,
  getLiquidGlassBorderColor,
  getLiquidGlassShadowBorderColor,
  type LiquidGlassVariant,
} from './LiquidGlassBackdrop';

export {
  LiquidGlassBackdrop,
  LiquidGlassSheetBackground,
  getLiquidGlassBorderColor,
  getLiquidGlassShadowBorderColor,
  type LiquidGlassVariant,
};

export type GlassIntensity = 'subtle' | 'medium' | 'strong' | 'artwork' | 'player';

export interface GlassSurfaceProps {
  children?: React.ReactNode;
  intensity?: GlassIntensity;
  radius?: number;
  padding?: number;
  bordered?: boolean;
  specular?: boolean;
  elevated?: boolean;
  gradient?: boolean;
  allowIosBlur?: boolean;
  blur?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Liquid Glass frosted surface with translucent fills, optional specular sheen,
 * and hardware-accelerated Backdrop Blur when enabled for floating Chrome.
 */
export const GlassSurface = React.memo(function GlassSurface({
  children,
  intensity = 'medium',
  radius = 22,
  padding,
  bordered = true,
  specular = false,
  elevated = false,
  gradient = false,
  allowIosBlur = false,
  blur = false,
  style,
}: GlassSurfaceProps) {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const blurTarget = useBlurTarget();
  const blurTargetRef = useMemo(
    () => (blurTarget ? {current: blurTarget} : undefined),
    [blurTarget],
  );
  const adaptiveLiveBlur = useAdaptivePerformanceStore(
    state => state.policy.enableLiveBlur,
  );
  const useLiveBlur =
    adaptiveLiveBlur &&
    (blur || allowIosBlur) &&
    (Platform.OS === 'ios' || Boolean(blurTargetRef));

  const backgroundColor =
    intensity === 'strong'
      ? glass.fillStrong
      : intensity === 'subtle'
        ? glass.pillFill
        : intensity === 'artwork'
          ? glass.artworkButtonFill
          : intensity === 'player'
            ? glass.playerSurface
            : glass.fill;

  const borderColor =
    intensity === 'artwork'
      ? glass.artworkBorder
      : intensity === 'player'
        ? glass.playerBorder
        : getLiquidGlassBorderColor(isDark);

  const shadowStyle: ViewStyle | undefined = elevated
    ? {
        elevation: Platform.OS === 'android' ? 4 : 0,
      }
    : undefined;

  const isArtworkOrPlayer = intensity === 'artwork' || intensity === 'player';
  const baseFill = isArtworkOrPlayer
    ? backgroundColor
    : isDark
      ? 'rgba(24, 30, 44, 0.06)'
      : 'rgba(255, 253, 249, 0.08)';
  const backdropVariant: LiquidGlassVariant =
    intensity === 'strong'
      ? 'popup'
      : intensity === 'subtle'
        ? 'pill'
        : 'card';

  return (
    <View
      style={[
        styles.surfaceBase,
        {
          backgroundColor: gradient ? 'transparent' : baseFill,
          borderColor,
          borderRadius: radius,
          borderWidth: bordered ? StyleSheet.hairlineWidth : 0,
          padding,
        },
        shadowStyle,
        style,
      ]}>
      {!isArtworkOrPlayer ? (
        <LiquidGlassBackdrop
          variant={backdropVariant}
          isDark={isDark}
          blurActive={Boolean(useLiveBlur)}
          blurTarget={blurTarget}
          showTopRim={specular || radius >= 16}
          topRimInset={Math.max(10, Math.round(radius * 0.45))}
        />
      ) : (
        <>
          {useLiveBlur ? (
            <BlurView
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
              tint="dark"
              intensity={42}
              blurReductionFactor={Platform.OS === 'android' ? 6 : 3}
              blurMethod={blurTargetRef ? 'dimezisBlurView' : undefined}
              blurTarget={blurTargetRef}
            />
          ) : null}
          {gradient ? (
            <LinearGradient
              pointerEvents="none"
              colors={[glass.gradientTop, glass.gradientBottom]}
              start={{x: 0.1, y: 0}}
              end={{x: 0.9, y: 1}}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </>
      )}
      {children}
    </View>
  );
});

export interface GlassCardProps extends GlassSurfaceProps {}

/** Material 3 rounded tonal card for panels, dialogs, and grouped content. */
export const GlassCard = React.memo(function GlassCard({
  radius = 24,
  padding = 16,
  elevated = false,
  gradient: _gradient = false,
  ...rest
}: GlassCardProps) {
  return (
    <GlassSurface
      radius={radius}
      padding={padding}
      elevated={elevated}
      {...rest}
    />
  );
});

export interface GlassButtonProps {
  children: React.ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  intensity?: GlassIntensity;
  radius?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/** Interactive Material 3 tonal button with Android native ripple and >=48dp touch area. */
export const GlassButton = React.memo(function GlassButton({
  children,
  onPress,
  disabled = false,
  intensity = 'strong',
  radius = 999,
  paddingHorizontal = 16,
  paddingVertical = 10,
  accessibilityLabel,
  accessibilityHint,
  style,
}: GlassButtonProps) {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);

  const isArtworkOrPlayer = intensity === 'artwork' || intensity === 'player';
  const backgroundColor =
    intensity === 'artwork'
      ? glass.artworkButtonFill
      : intensity === 'player'
        ? glass.playerSurface
        : isDark
          ? 'rgba(24, 30, 44, 0.06)'
          : 'rgba(255, 253, 249, 0.08)';

  const borderColor =
    intensity === 'artwork'
      ? glass.artworkBorder
      : intensity === 'player'
        ? glass.playerBorder
        : getLiquidGlassBorderColor(isDark);

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      hitSlop={{top: 4, bottom: 4, left: 4, right: 4}}
      android_ripple={{
        color: rippleColor(
          intensity === 'artwork' || intensity === 'player'
            ? '#FFFFFF'
            : colors.onSurface,
        ),
        borderless: false,
      }}
      style={[
        styles.buttonBase,
        {
          backgroundColor,
          borderColor,
          borderRadius: radius,
          borderWidth: StyleSheet.hairlineWidth,
          minHeight: 40,
          opacity: disabled ? 0.52 : 1,
          overflow: 'hidden',
          paddingHorizontal,
          paddingVertical,
        },
        style,
      ]}>
      {!isArtworkOrPlayer ? (
        <LiquidGlassBackdrop
          variant={intensity === 'subtle' ? 'pill' : 'bar'}
          isDark={isDark}
          topRimInset={Math.min(16, Math.max(10, Math.round(radius * 0.25)))}
        />
      ) : null}
      {children}
    </Pressable>
  );
});

export interface GlassCapsuleProps extends GlassButtonProps {}

/** Material 3 pill chip / capsule for headers, filters, and status pills. */
export const GlassCapsule = React.memo(function GlassCapsule({
  paddingHorizontal = 14,
  paddingVertical = 8,
  intensity = 'subtle',
  ...rest
}: GlassCapsuleProps) {
  return (
    <GlassButton
      radius={999}
      intensity={intensity}
      paddingHorizontal={paddingHorizontal}
      paddingVertical={paddingVertical}
      {...rest}
    />
  );
});

export interface GlassNavigationSurfaceProps extends GlassSurfaceProps {}

/** Frosted Liquid Glass navigation surface. */
export const GlassNavigationSurface = React.memo(function GlassNavigationSurface({
  radius = 0,
  intensity = 'strong',
  elevated = false,
  gradient = true,
  blur = true,
  ...rest
}: GlassNavigationSurfaceProps) {
  return (
    <GlassSurface
      radius={radius}
      intensity={intensity}
      elevated={elevated}
      gradient={gradient}
      blur={blur}
      {...rest}
    />
  );
});

export interface GlassDialogProps {
  visible: boolean;
  onDismiss: () => void;
  children: React.ReactNode;
  dismissible?: boolean;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
}

/** Centered Liquid Glass modal dialog with frosted backdrop tint. */
export const GlassDialog = React.memo(function GlassDialog({
  visible,
  onDismiss,
  children,
  dismissible = true,
  maxWidth = 420,
  style,
}: GlassDialogProps) {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const blurTarget = useBlurTarget();

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) onDismiss();
      }}>
      <View
        style={[
          styles.dialogOverlay,
          {backgroundColor: glass.backdrop},
        ]}>
        {dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
            focusable={false}
            style={StyleSheet.absoluteFill}
            onPress={onDismiss}
          />
        ) : null}
        <View
          style={[
            styles.dialogCard,
            {
              backgroundColor: 'transparent',
              borderColor: getLiquidGlassBorderColor(isDark),
              borderRadius: 28,
              borderWidth: StyleSheet.hairlineWidth,
              maxWidth,
              width: '100%',
              padding: 24,
            },
            style,
          ]}>
          <LiquidGlassBackdrop
            variant="modal"
            isDark={isDark}
            blurActive={Platform.OS === 'ios'}
            blurTarget={blurTarget}
            topRimInset={22}
          />
          {children}
        </View>
      </View>
    </Modal>
  );
});

export interface GlassBottomSheetProps {
  visible: boolean;
  onDismiss: () => void;
  children: React.ReactNode;
  dismissible?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Bottom-anchored Liquid Glass modal sheet with frosted backdrop blur. */
export const GlassBottomSheet = React.memo(function GlassBottomSheet({
  visible,
  onDismiss,
  children,
  dismissible = true,
  style,
}: GlassBottomSheetProps) {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const blurTarget = useBlurTarget();

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) onDismiss();
      }}>
      <View
        style={[
          styles.sheetOverlay,
          {backgroundColor: glass.backdrop},
        ]}>
        {dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss sheet"
            focusable={false}
            style={StyleSheet.absoluteFill}
            onPress={onDismiss}
          />
        ) : null}
        <View
          style={[
            styles.sheetCard,
            {
              backgroundColor: 'transparent',
              borderColor: getLiquidGlassBorderColor(isDark),
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderWidth: StyleSheet.hairlineWidth,
              borderBottomWidth: 0,
              overflow: 'hidden',
              padding: 20,
            },
            style,
          ]}>
          <LiquidGlassBackdrop
            variant="modal"
            isDark={isDark}
            blurActive={Platform.OS === 'ios'}
            blurTarget={blurTarget}
            topRimInset={22}
          />
          <View
            style={[
              styles.sheetHandle,
              {backgroundColor: glass.borderStrong},
            ]}
          />
          {children}
        </View>
      </View>
    </Modal>
  );
});

export interface EmptyStateViewProps {
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  isError?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Shared Stock Material 3 empty and error state display. */
export const EmptyStateView = React.memo(function EmptyStateView({
  icon = 'package-variant',
  title,
  message,
  actionLabel,
  onAction,
  compact = false,
  isError = false,
  style,
}: EmptyStateViewProps) {
  const colors = useM3Colors();

  return (
    <View
      style={[
        styles.emptyContainer,
        compact ? styles.emptyContainerCompact : styles.emptyContainerDefault,
        style,
      ]}>
      <View
        style={[
          styles.emptyIconShell,
          {
            backgroundColor: isError
              ? colors.errorContainer
              : colors.surfaceContainerHigh,
            height: compact ? 52 : 68,
            width: compact ? 52 : 68,
            borderRadius: compact ? 16 : 22,
          },
        ]}>
        <MaterialCommunityIcons
          name={icon}
          size={compact ? 26 : 34}
          color={isError ? colors.onErrorContainer : colors.onSurfaceVariant}
        />
      </View>
      <AppText
        role={compact ? 'titleMediumEmphasized' : 'titleLarge'}
        style={{
          color: isError ? colors.error : colors.onSurface,
          marginTop: compact ? 12 : 16,
          textAlign: 'center',
        }}>
        {title}
      </AppText>
      {message ? (
        <AppText
          role="bodyMedium"
          style={{
            color: colors.onSurfaceVariant,
            marginTop: 6,
            maxWidth: 320,
            paddingHorizontal: 16,
            textAlign: 'center',
          }}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          android_ripple={{color: rippleColor(colors.onPrimary), borderless: false}}
          style={[
            styles.emptyActionBtn,
            {backgroundColor: colors.primary},
          ]}>
          <AppText role="button" style={{color: colors.onPrimary}}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
});

export interface SectionHeadingProps {
  title: string;
  badgeText?: string | number;
  rightSlot?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Shared Material 3 section heading row with crisp Stock typography and count pill. */
export const SectionHeading = React.memo(function SectionHeading({
  title,
  badgeText,
  rightSlot,
  style,
}: SectionHeadingProps) {
  const colors = useM3Colors();

  return (
    <View style={[styles.sectionRow, style]}>
      <AppText
        role="titleMediumEmphasized"
        numberOfLines={1}
        style={{color: colors.onBackground, flexShrink: 1}}>
        {title}
      </AppText>
      {rightSlot ??
        (badgeText !== undefined ? (
          <View
            style={[
              styles.sectionBadge,
              {backgroundColor: colors.secondaryContainer},
            ]}>
            <AppText
              role="labelMedium"
              style={{color: colors.onSecondaryContainer}}>
              {badgeText}
            </AppText>
          </View>
        ) : null)}
    </View>
  );
});

const styles = StyleSheet.create({
  surfaceBase: {
    overflow: 'hidden',
    position: 'relative',
  },
  buttonBase: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dialogOverlay: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  dialogCard: {
    overflow: 'hidden',
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
  },
  sheetHandle: {
    alignSelf: 'center',
    borderRadius: 999,
    height: 4,
    marginBottom: 16,
    width: 32,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainerDefault: {
    paddingHorizontal: 24,
    paddingVertical: 56,
  },
  emptyContainerCompact: {
    paddingHorizontal: 16,
    paddingVertical: 32,
  },
  emptyIconShell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyActionBtn: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    marginTop: 18,
    minHeight: 44,
    overflow: 'hidden',
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  sectionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionBadge: {
    alignItems: 'center',
    borderRadius: 999,
    minWidth: 32,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
