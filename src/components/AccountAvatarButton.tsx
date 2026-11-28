import React from 'react';
import {Image, Pressable, StyleSheet, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from './ui/Text';
import {TVFocusable} from './tv';
import {isTV} from '../lib/tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import {useM3Colors} from '../theme/M3PaletteContext';
import {AAK_BRAND, getThemeFromColors} from '../theme/tokens';
import {useAccountStore} from '../lib/zustand/accountStore';
import {getAvatarPreset} from '../lib/account/accountService';

interface AccountAvatarButtonProps {
  disabled?: boolean;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  nextFocusUp?: number | null;
  onLayout?: (event: any) => void;
}

const AccountAvatarButton = React.forwardRef<View, AccountAvatarButtonProps>(
  (
    {
      disabled = false,
      onPress,
      hasTVPreferredFocus,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      nextFocusUp,
      onLayout,
    },
    ref,
  ) => {
    const colors = useM3Colors();
    const {glass} = getThemeFromColors(colors);
    const focusBorderColor = useTVFocusBorderColor();
    const profile = useAccountStore(state => state.profile);
    const membership = useAccountStore(state => state.membership);

    const isGuest = profile.authMode === 'guest';
    const isPremium = membership.isEntitled;
    const preset = getAvatarPreset(profile.avatarPresetId);
    const initialLetter = (profile.displayName.trim()[0] || 'A').toUpperCase();

    const size = isTV ? 48 : 44;
    const radius = size / 2;

    const borderColor = isPremium
      ? AAK_BRAND.accentGold
      : glass.artworkBorder;

    const renderAvatarBody = () => (
      <View
        style={[
          styles.avatarInner,
          {
            borderRadius: radius - 2,
            backgroundColor: isGuest
              ? glass.artworkButtonFill
              : preset.gradientStart,
          },
        ]}>
        {profile.customAvatarUri ? (
          <Image
            source={{uri: profile.customAvatarUri}}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : isGuest ? (
          <MaterialCommunityIcons
            name="account-outline"
            size={isTV ? 25 : 22}
            color="#F4F2ED"
          />
        ) : (
          <AppText
            role="labelLargeEmphasized"
            style={{
              color: '#F4F2ED',
              fontSize: isTV ? 17 : 15,
              fontWeight: '700',
            }}>
            {initialLetter}
          </AppText>
        )}

        {isPremium ? (
          <View style={styles.premiumBadge}>
            <MaterialCommunityIcons
              name="crown"
              size={10}
              color="#1A1305"
            />
          </View>
        ) : !isGuest ? (
          <View
            style={[
              styles.activeDot,
              {
                borderColor: preset.gradientEnd,
              },
            ]}
          />
        ) : null}
      </View>
    );

    if (isTV) {
      return (
        <TVFocusable
          ref={ref}
          onLayout={onLayout}
          accessibilityLabel={
            isGuest
              ? 'Open account menu (Guest)'
              : `Open account menu (${profile.displayName})`
          }
          accessibilityRole="button"
          disabled={disabled}
          hasTVPreferredFocus={hasTVPreferredFocus}
          nextFocusDown={nextFocusDown}
          nextFocusLeft={nextFocusLeft}
          nextFocusRight={nextFocusRight}
          nextFocusUp={nextFocusUp}
          onPress={onPress}
          borderRadius={radius}
          focusScale={1.18}
          focusBorderColor={focusBorderColor}
          style={{
            alignItems: 'center',
            backgroundColor: glass.artworkButtonFill,
            borderColor,
            borderRadius: radius,
            borderWidth: isPremium ? 1.5 : 1,
            height: size,
            justifyContent: 'center',
            opacity: disabled ? 0 : 1,
            width: size,
          }}>
          {renderAvatarBody()}
        </TVFocusable>
      );
    }

    return (
      <Pressable
        ref={ref as any}
        onLayout={onLayout}
        accessibilityLabel={
          isGuest
            ? 'Open account menu (Guest)'
            : `Open account menu (${profile.displayName})`
        }
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        android_ripple={{color: 'rgba(244, 242, 237, 0.18)', borderless: false}}
        style={{
          alignItems: 'center',
          backgroundColor: glass.artworkButtonFill,
          borderColor,
          borderRadius: radius,
          borderWidth: isPremium ? 1.5 : 1,
          height: size,
          justifyContent: 'center',
          opacity: disabled ? 0 : 1,
          width: size,
        }}>
        {renderAvatarBody()}
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  avatarInner: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  premiumBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: AAK_BRAND.accentGold,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#0F131C',
  },
  activeDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#34D399',
    borderWidth: 1.5,
  },
});

export default AccountAvatarButton;
