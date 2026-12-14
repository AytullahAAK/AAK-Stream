import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {useBlurTarget} from './BlurTargetContext';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from './ui/LiquidGlassBackdrop';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import {
  getPopupTimingDuration,
  MOTION_EASING_CURVES,
} from '../lib/motion/motionSystem';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from './ui/Text';
import {TVFocusable} from './tv';
import {getAdaptiveModalSize} from '../lib/layout/responsive';
import {isTV} from '../lib/tv';
import {useAAKTheme, useM3Colors} from '../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../theme/tokens';
import {useAccountStore} from '../lib/zustand/accountStore';
import {getAvatarPreset} from '../lib/account/accountService';
import {useActivationStore} from '../lib/activation/deviceActivation';
import {useFloatingTabBarInset} from './navigation/FloatingTabBarInsetContext';

export type AccountPopupRoute =
  | 'AccountAuth'
  | 'AccountProfile'
  | 'AccountManage'
  | 'AAKPremium'
  | 'MyDevices'
  | 'PrivacySecurity'
  | 'Extensions'
  | 'Settings';

interface AccountPopupProps {
  visible: boolean;
  blurTarget?: View | React.RefObject<View | null> | null;
  onClose: () => void;
  onOpenSources?: () => void;
  onNavigate: (route: AccountPopupRoute) => void;
}

const POPUP_EASING = Easing.bezier(...MOTION_EASING_CURVES.standard);

export default function AccountPopup({
  visible,
  blurTarget: _blurTarget,
  onClose,
  onNavigate,
}: AccountPopupProps) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const contextBlurTarget = useBlurTarget();
  const effectiveBlurTarget =
    _blurTarget && 'current' in _blurTarget
      ? _blurTarget.current ?? contextBlurTarget
      : _blurTarget ?? contextBlurTarget;

  const profile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const activated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

  const reducedMotion = Boolean(useReducedMotion());
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const transitionIdRef = useRef(0);
  const progress = useSharedValue(visible ? 1 : 0);

  const finishClose = useCallback((id: number) => {
    if (id !== transitionIdRef.current) return;
    mountedRef.current = false;
    setMounted(false);
  }, []);

  useEffect(() => {
    const timing = {
      duration: getPopupTimingDuration(reducedMotion),
      easing: POPUP_EASING,
    };
    if (visible) {
      transitionIdRef.current += 1;
      if (!mountedRef.current) {
        progress.value = 0;
        mountedRef.current = true;
        setMounted(true);
        const rafId = requestAnimationFrame(() => {
          progress.value = withTiming(1, timing);
        });
        return () => cancelAnimationFrame(rafId);
      }
      progress.value = withTiming(1, timing);
      return;
    }

    if (!mountedRef.current) return;
    transitionIdRef.current += 1;
    const id = transitionIdRef.current;
    progress.value = withTiming(0, timing, finished => {
      if (finished) {
        runOnJS(finishClose)(id);
      }
    });
  }, [finishClose, progress, reducedMotion, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, visible]);

  const topOffset = isTV ? 76 : insets.top + 58;
  const leftOffset = isTV ? 24 : 16;
  const {width: cardWidth, maxHeight: maxCardHeight} = getAdaptiveModalSize(
    windowWidth,
    windowHeight,
    isTV ? 372 : 360,
    640,
    32,
    topOffset + (isTV ? 36 : floatingTabBarInset + 20),
  );
  // Keep live BlurView on iOS only; Android uses lightweight translucent Liquid Glass.

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const cardStyle = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: interpolate(t, [0, 0.65, 1], [0, 0.92, 1], Extrapolation.CLAMP),
      transform: [
        {
          translateX: interpolate(t, [0, 1], [-14, 0], Extrapolation.CLAMP),
        },
        {
          translateY: interpolate(t, [0, 1], [-12, 0], Extrapolation.CLAMP),
        },
        {
          scale: interpolate(t, [0, 1], [0.9, 1], Extrapolation.CLAMP),
        },
      ],
    };
  });

  if (!mounted) {
    return null;
  }

  const isGuest = profile.authMode === 'guest';
  const preset = getAvatarPreset(profile.avatarPresetId);
  const initialLetter = (profile.displayName.trim()[0] || 'A').toUpperCase();

  const handleAction = (route: AccountPopupRoute) => {
    onClose();
    onNavigate(route);
  };

  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, {zIndex: 65}]}>
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close account popup"
          focusable={false}
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: glass.backdrop,
            },
          ]}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.popupCard,
          cardStyle,
          {
            backgroundColor: 'transparent',
            top: topOffset,
            left: leftOffset,
            width: cardWidth,
            maxHeight: maxCardHeight,
            borderColor: getLiquidGlassBorderColor(isDark),
          },
        ]}>
        <LiquidGlassBackdrop
          variant="popup"
          blurActive={
            visible && (Platform.OS === 'ios' || Boolean(effectiveBlurTarget))
          }
          blurTarget={effectiveBlurTarget}
          isDark={isDark}
          topRimInset={18}
        />
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}>
          {/* Identity Summary Header */}
          <View style={styles.profileHeader}>
            <View
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: isGuest
                    ? glass.pillFill
                    : preset.gradientStart,
                  borderColor: membership.isEntitled
                    ? AAK_BRAND.accentGold
                    : glass.borderStrong,
                },
              ]}>
              {isGuest ? (
                <MaterialCommunityIcons
                  name="account-outline"
                  size={24}
                  color={colors.onSurface}
                />
              ) : (
                <AppText
                  role="titleMediumEmphasized"
                  style={{color: '#F4F2ED'}}>
                  {initialLetter}
                </AppText>
              )}
            </View>

            <View style={{flex: 1, gap: 2}}>
              <View style={styles.nameRow}>
                <AppText
                  role="titleMediumEmphasized"
                  numberOfLines={1}
                  style={{color: colors.onSurface, flexShrink: 1}}>
                  {profile.displayName}
                </AppText>
                {membership.isEntitled ? (
                  <View style={styles.premiumPill}>
                    <MaterialCommunityIcons
                      name="crown"
                      size={11}
                      color="#1A1305"
                    />
                    <AppText
                      role="labelSmall"
                      style={{color: '#1A1305', fontWeight: '700'}}>
                      PREMIUM
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText
                role="bodySmall"
                numberOfLines={1}
                style={{color: colors.onSurfaceVariant}}>
                {isGuest
                  ? 'Guest Mode · Local library & history active'
                  : profile.accountId
                    ? `@${profile.username} · ${profile.accountId}`
                    : `@${profile.username}`}
              </AppText>
            </View>
          </View>

          {/* Status chips */}
          <View style={styles.chipRow}>
            {!isGuest ? (
              <View
                style={[
                  styles.chip,
                  {backgroundColor: glass.pillFill, borderColor: glass.border},
                ]}>
                <MaterialCommunityIcons
                  name={profile.isCloudBacked ? 'cloud-check-outline' : 'database-lock-outline'}
                  size={13}
                  color={profile.isCloudBacked ? colors.primary : '#34D399'}
                />
                <AppText role="labelSmall" style={{color: colors.onSurface}}>
                  {profile.isCloudBacked ? 'Cloud Account' : 'Offline Account'}
                </AppText>
              </View>
            ) : null}
            <View
              style={[
                styles.chip,
                {backgroundColor: glass.pillFill, borderColor: glass.border},
              ]}>
              <MaterialCommunityIcons
                name={activated ? 'shield-check-outline' : 'shield-alert-outline'}
                size={13}
                color={activated ? '#34D399' : AAK_BRAND.accentGold}
              />
              <AppText role="labelSmall" style={{color: colors.onSurface}}>
                {activated
                  ? `Activated (${shortDeviceId || 'Device'})`
                  : 'Device Activation Pending'}
              </AppText>
            </View>
            <View
              style={[
                styles.chip,
                {backgroundColor: glass.pillFill, borderColor: glass.border},
              ]}>
              <MaterialCommunityIcons
                name="star-four-points-outline"
                size={13}
                color={AAK_BRAND.accentGold}
              />
              <AppText role="labelSmall" style={{color: colors.onSurface}}>
                {membership.isEntitled ? 'AAK Premium' : 'Free Plan'}
              </AppText>
            </View>
          </View>

          <View style={[styles.divider, {backgroundColor: glass.border}]} />

          {/* Primary Account Entry */}
          {isGuest ? (
            <PopupMenuRow
              hasTVPreferredFocus={isTV}
              icon="login"
              title="Sign In or Offline Account"
              subtitle="Create local Account ID or sign in · Cloud sync soon"
              highlight={true}
              colors={colors}
              glass={glass}
              onPress={() => handleAction('AccountAuth')}
            />
          ) : (
            <>
              <PopupMenuRow
                hasTVPreferredFocus={isTV}
                icon="account-circle-outline"
                title="Profile Dashboard"
                subtitle={`${profile.accountId ?? `@${profile.username}`} · Edit avatar & info`}
                highlight={true}
                colors={colors}
                glass={glass}
                onPress={() => handleAction('AccountProfile')}
              />
              <PopupMenuRow
                icon="account-cog-outline"
                title="Manage Account"
                subtitle="Account ID, local password & cloud readiness"
                colors={colors}
                glass={glass}
                onPress={() => handleAction('AccountManage')}
              />
            </>
          )}

          {/* Premium + Device + Security + Settings */}
          <PopupMenuRow
            icon="crown-outline"
            iconAccent={AAK_BRAND.accentGold}
            title="AAK Premium"
            subtitle="Plans, benefits & billing preview"
            colors={colors}
            glass={glass}
            onPress={() => handleAction('AAKPremium')}
          />

          <PopupMenuRow
            icon="cellphone-link"
            title="My Devices"
            subtitle="Offline activation & linked device slots"
            colors={colors}
            glass={glass}
            onPress={() => handleAction('MyDevices')}
          />

          <PopupMenuRow
            icon="shield-lock-outline"
            title="Privacy & Security"
            subtitle="Hardware lock, local storage & safeguards"
            colors={colors}
            glass={glass}
            onPress={() => handleAction('PrivacySecurity')}
          />

          <PopupMenuRow
            icon="cog-outline"
            title="App Settings"
            subtitle="Player, appearance, backup & extensions"
            colors={colors}
            glass={glass}
            onPress={() => handleAction('Settings')}
          />

          {!isGuest ? (
            <>
              <View style={[styles.divider, {backgroundColor: glass.border}]} />
              <PopupMenuRow
                icon="logout"
                iconAccent="#F87171"
                title="Log Out to Guest Mode"
                subtitle="Keeps watch history, offline account & activation"
                colors={colors}
                glass={glass}
                onPress={async () => {
                  await signOutToGuest();
                  onClose();
                }}
              />
            </>
          ) : null}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function PopupMenuRow({
  icon,
  iconAccent,
  title,
  subtitle,
  highlight = false,
  hasTVPreferredFocus = false,
  colors,
  glass,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconAccent?: string;
  title: string;
  subtitle: string;
  highlight?: boolean;
  hasTVPreferredFocus?: boolean;
  colors: any;
  glass: any;
  onPress: () => void;
}) {
  return (
    <TVFocusable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      borderRadius={16}
      style={[
        styles.menuRow,
        {
          backgroundColor: highlight ? glass.selectionFill : 'transparent',
          borderColor: highlight ? glass.border : 'transparent',
          borderWidth: highlight ? StyleSheet.hairlineWidth : 0,
        },
      ]}>
      <View
        style={[
          styles.rowIconWrap,
          {
            backgroundColor: highlight ? colors.primaryContainer : glass.pillFill,
          },
        ]}>
        <MaterialCommunityIcons
          name={icon}
          size={19}
          color={
            iconAccent ??
            (highlight ? colors.onPrimaryContainer : colors.onSurface)
          }
        />
      </View>
      <View style={{flex: 1}}>
        <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
          {title}
        </AppText>
        <AppText
          role="labelSmall"
          numberOfLines={1}
          style={{color: colors.onSurfaceVariant}}>
          {subtitle}
        </AppText>
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={18}
        color={colors.onSurfaceVariant}
      />
    </TVFocusable>
  );
}

const styles = StyleSheet.create({
  popupCard: {
    position: 'absolute',
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 6,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 16,
    gap: 6,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 6,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  premiumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: AAK_BRAND.accentGold,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    marginHorizontal: 4,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 16,
  },
  rowIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
