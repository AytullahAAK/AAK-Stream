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
import {BlurView} from 'expo-blur';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from './ui/Text';
import {TVFocusable} from './tv';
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
  blurTarget?: React.RefObject<View | null>;
  onClose: () => void;
  onOpenSources: () => void;
  onNavigate: (route: AccountPopupRoute) => void;
}

const DARK_POPUP_GRADIENT = [
  'rgba(24, 30, 44, 0.72)',
  'rgba(15, 19, 28, 0.86)',
];
const LIGHT_POPUP_GRADIENT = [
  'rgba(255, 252, 247, 0.78)',
  'rgba(239, 232, 221, 0.88)',
];

const POPUP_TIMING = {
  duration: 210,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
};

export default function AccountPopup({
  visible,
  blurTarget,
  onClose,
  onOpenSources,
  onNavigate,
}: AccountPopupProps) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();

  const profile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const activated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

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
    if (visible) {
      transitionIdRef.current += 1;
      if (!mountedRef.current) {
        progress.value = 0;
        mountedRef.current = true;
        setMounted(true);
        const rafId = requestAnimationFrame(() => {
          progress.value = withTiming(1, POPUP_TIMING);
        });
        return () => cancelAnimationFrame(rafId);
      }
      progress.value = withTiming(1, POPUP_TIMING);
      return;
    }

    if (!mountedRef.current) return;
    transitionIdRef.current += 1;
    const id = transitionIdRef.current;
    progress.value = withTiming(0, POPUP_TIMING, finished => {
      if (finished) {
        runOnJS(finishClose)(id);
      }
    });
  }, [finishClose, progress, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, visible]);

  const cardWidth = isTV ? 372 : Math.min(windowWidth - 32, 344);
  const topOffset = isTV ? 76 : insets.top + 58;
  const leftOffset = isTV ? 24 : 16;
  const maxCardHeight = Math.min(
    windowHeight - topOffset - (isTV ? 36 : floatingTabBarInset + 20),
    540,
  );
  const useAndroidBlur = Boolean(blurTarget?.current);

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
        {(Platform.OS === 'ios' || useAndroidBlur) && (
          <BlurView
            style={StyleSheet.absoluteFill}
            tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
            intensity={isDark ? 36 : 42}
            blurReductionFactor={3.2}
            blurMethod={useAndroidBlur ? 'dimezisBlurView' : undefined}
            blurTarget={blurTarget}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close account popup"
          focusable={false}
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? 'rgba(7, 10, 16, 0.38)'
                : 'rgba(29, 27, 24, 0.16)',
            },
          ]}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.popupCard,
          cardStyle,
          {
            top: topOffset,
            left: leftOffset,
            width: cardWidth,
            maxHeight: maxCardHeight,
            borderColor: glass.borderStrong,
          },
        ]}>
        {(Platform.OS === 'ios' || useAndroidBlur) && (
          <BlurView
            style={StyleSheet.absoluteFill}
            tint={
              isDark
                ? 'systemUltraThinMaterialDark'
                : 'systemUltraThinMaterialLight'
            }
            intensity={isDark ? 72 : 78}
            blurReductionFactor={2.6}
            blurMethod={useAndroidBlur ? 'dimezisBlurView' : undefined}
            blurTarget={blurTarget}
          />
        )}
        <LinearGradient
          colors={isDark ? DARK_POPUP_GRADIENT : LIGHT_POPUP_GRADIENT}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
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
                  : `${profile.email} · Demo Preview`}
              </AppText>
            </View>
          </View>

          {/* Status chips */}
          <View style={styles.chipRow}>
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
              title="Sign In or Create Account"
              subtitle="Account UI preview · Cloud sync coming soon"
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
                subtitle={`@${profile.username} · Edit avatar & info`}
                highlight={true}
                colors={colors}
                glass={glass}
                onPress={() => handleAction('AccountProfile')}
              />
              <PopupMenuRow
                icon="account-cog-outline"
                title="Manage Account"
                subtitle="Account identity & demo session details"
                colors={colors}
                glass={glass}
                onPress={() => handleAction('AccountManage')}
              />
            </>
          )}

          {/* Premium + Sources + Device + Security */}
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
            icon="layers-triple-outline"
            title="Content Sources"
            subtitle="Switch active catalog provider"
            colors={colors}
            glass={glass}
            onPress={onOpenSources}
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
                title="Sign Out to Guest Mode"
                subtitle="Keeps watch history, downloads & activation"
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
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 18,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 14},
    shadowOpacity: 0.34,
    shadowRadius: 24,
  },
  scrollContent: {
    padding: 14,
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
