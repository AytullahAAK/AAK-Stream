import React from 'react';
import {StyleSheet, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {SettingsStackParamList} from '../../App';
import AccountScreenLayout, {
  AccountGlassCard,
} from '../../components/account/AccountScreenLayout';
import AppText from '../../components/ui/Text';
import {TVFocusable} from '../../components/tv';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {AAK_DARK_GLASS, AAK_LIGHT_GLASS} from '../../theme/tokens';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {showAppDialog} from '../../lib/zustand/appDialogStore';

type Props = NativeStackScreenProps<SettingsStackParamList, 'AccountManage'>;

export default function AccountManageScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const profile = useAccountStore(state => state.profile);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const isGuest = profile.authMode === 'guest';

  const handleComingSoon = (feature: string) => {
    showAppDialog({
      title: `${feature} · Coming Soon`,
      message:
        'Cloud account endpoints and remote credential management are not live yet. This will become active when the AAK Control Center backend launches.',
      actions: [{label: 'OK', variant: 'primary'}],
    });
  };

  return (
    <AccountScreenLayout
      title="Manage Account"
      subtitle="Identity & Cloud Sync Controls"
      badgeText={isGuest ? 'Guest' : 'Local Demo'}>
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Active Identity
        </AppText>
        <RowItem
          label="Display Name"
          value={profile.displayName}
          colors={colors}
        />
        <RowItem label="Handle" value={`@${profile.username}`} colors={colors} />
        <RowItem label="Email" value={profile.email} colors={colors} />
        <RowItem label="Session Note" value={profile.joinedLabel} colors={colors} />
      </AccountGlassCard>

      <AccountGlassCard style={{padding: 8, gap: 4}}>
        <ActionRow
          icon="account-edit-outline"
          title="Edit Profile Appearance"
          subtitle="Change display name, handle & avatar preset"
          colors={colors}
          onPress={() => navigation.navigate('AccountProfile')}
        />
        <ActionRow
          icon="cloud-upload-outline"
          title="Cloud Profile Sync"
          subtitle="Coming Soon · Sync watchlist & preferences"
          colors={colors}
          onPress={() => handleComingSoon('Cloud Profile Sync')}
        />
        <ActionRow
          icon="key-change"
          title="Change Password"
          subtitle="Coming Soon · Requires cloud auth server"
          colors={colors}
          onPress={() => handleComingSoon('Password Update')}
        />
        <ActionRow
          icon="account-remove-outline"
          title="Delete Cloud Account"
          subtitle="Coming Soon · Available once cloud accounts launch"
          colors={colors}
          onPress={() => handleComingSoon('Account Deletion')}
        />
      </AccountGlassCard>

      {isGuest ? (
        <TVFocusable
          onPress={() => navigation.navigate('AccountAuth', {initialTab: 'signin'})}
          borderRadius={16}
          style={[styles.primaryBtn, {backgroundColor: colors.primary}]}>
          <MaterialCommunityIcons
            name="login"
            size={19}
            color={colors.onPrimary}
          />
          <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
            Sign In or Create Account
          </AppText>
        </TVFocusable>
      ) : (
        <TVFocusable
          onPress={() => {
            showAppDialog({
              title: 'Sign Out to Guest Mode?',
              message:
                'Your Watch History, Library, Downloads, Providers, Settings, and Offline Device Activation remain intact.',
              actions: [
                {label: 'Cancel'},
                {
                  label: 'Sign Out',
                  variant: 'destructive',
                  onPress: async () => {
                    await signOutToGuest();
                    navigation.goBack();
                  },
                },
              ],
            });
          }}
          borderRadius={16}
          style={[
            styles.signOutBtn,
            {
              backgroundColor: glass.fillStrong,
              borderColor: 'rgba(248, 113, 113, 0.45)',
            },
          ]}>
          <MaterialCommunityIcons name="logout" size={19} color="#F87171" />
          <AppText role="titleSmallEmphasized" style={{color: '#F87171'}}>
            Sign Out to Guest Mode
          </AppText>
        </TVFocusable>
      )}
    </AccountScreenLayout>
  );
}

function RowItem({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: any;
}) {
  return (
    <View style={styles.rowItem}>
      <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
        {label}
      </AppText>
      <AppText
        role="labelMediumEmphasized"
        numberOfLines={1}
        style={{color: colors.onSurface, flexShrink: 1, textAlign: 'right'}}>
        {value}
      </AppText>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  colors,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  subtitle: string;
  colors: any;
  onPress: () => void;
}) {
  return (
    <TVFocusable onPress={onPress} borderRadius={16} style={styles.actionRow}>
      <MaterialCommunityIcons name={icon} size={21} color={colors.onSurface} />
      <View style={{flex: 1}}>
        <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
          {title}
        </AppText>
        <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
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
  rowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 3,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 16,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
});
