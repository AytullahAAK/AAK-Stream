import React, {useState} from 'react';
import {
  Clipboard,
  Platform,
  StyleSheet,
  Text as SystemText,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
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

const SANS_FONT = Platform.select({android: 'sans-serif', ios: 'System'});
const MONO_FONT = Platform.select({android: 'monospace', ios: 'Courier'});

export default function AccountManageScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const profile = useAccountStore(state => state.profile);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const changeOfflinePassword = useAccountStore(
    state => state.changeOfflinePassword,
  );
  const deleteOfflineAccount = useAccountStore(
    state => state.deleteOfflineAccount,
  );

  const isGuest = profile.authMode === 'guest';
  const isOfflineLocal = profile.authMode === 'offline_local';

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleComingSoon = (feature: string) => {
    showAppDialog({
      title: `${feature} · Backend Required`,
      message:
        'Cloud synchronization, remote password recovery, and admin-panel binding require the AAK Cloud Server, which is not active yet. Offline Accounts continue working safely on this device.',
      actions: [{label: 'OK', variant: 'primary'}],
    });
  };

  const handleCopyId = () => {
    if (!profile.accountId) return;
    Clipboard.setString(profile.accountId);
    if (Platform.OS === 'android') {
      ToastAndroid.show(`Copied ${profile.accountId}`, ToastAndroid.SHORT);
    }
  };

  const handleUpdatePassword = async () => {
    setPasswordFeedback(null);
    if (!currentPassword) {
      setPasswordFeedback('Enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordFeedback('New password must be at least 6 characters.');
      return;
    }
    try {
      await changeOfflinePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setShowPasswordForm(false);
      if (Platform.OS === 'android') {
        ToastAndroid.show('Local password updated cleanly', ToastAndroid.SHORT);
      }
    } catch (err) {
      setPasswordFeedback(
        err instanceof Error ? err.message : 'Unable to update local password.',
      );
    }
  };

  const handleDeleteLocalAccount = async () => {
    setDeleteError(null);
    if (!profile.accountId) return;
    if (!deletePassword) {
      setDeleteError('Enter your password to permanently delete this offline account.');
      return;
    }
    try {
      await deleteOfflineAccount(profile.accountId, deletePassword);
      setDeletePassword('');
      setShowDeleteConfirm(false);
      if (Platform.OS === 'android') {
        ToastAndroid.show('Offline account removed from vault', ToastAndroid.SHORT);
      }
      navigation.goBack();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not verify password.',
      );
    }
  };

  return (
    <AccountScreenLayout
      title="Manage Account"
      subtitle="Identity, Vault Credentials & Cloud Readiness"
      badgeText={
        isGuest ? 'Guest' : isOfflineLocal ? 'Offline Vault' : 'Cloud Synced'
      }>
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Active Identity
        </AppText>
        <RowItem
          label="Account ID"
          value={profile.accountId ?? 'None (Guest)'}
          colors={colors}
          mono={Boolean(profile.accountId)}
        />
        <RowItem
          label="Display Name"
          value={profile.displayName}
          colors={colors}
        />
        <RowItem label="Handle" value={`@${profile.username}`} colors={colors} />
        <RowItem
          label="Email"
          value={profile.email || 'Not set (Offline)'}
          colors={colors}
        />
        <RowItem label="Status" value={profile.joinedLabel} colors={colors} />
      </AccountGlassCard>

      <AccountGlassCard style={{padding: 8, gap: 4}}>
        {profile.accountId ? (
          <ActionRow
            icon="content-copy"
            title="Copy Account ID"
            subtitle={profile.accountId}
            colors={colors}
            onPress={handleCopyId}
          />
        ) : null}
        {!isGuest ? (
          <ActionRow
            icon="account-edit-outline"
            title="Edit Profile Appearance"
            subtitle="Change display name, handle, email & avatar style"
            colors={colors}
            onPress={() => navigation.navigate('AccountProfile')}
          />
        ) : null}
        {isOfflineLocal ? (
          <ActionRow
            icon="key-change"
            title="Change Local Password"
            subtitle="Re-hash credential inside Android Keystore vault"
            colors={colors}
            onPress={() => {
              setPasswordFeedback(null);
              setShowPasswordForm(v => !v);
            }}
          />
        ) : null}
        <ActionRow
          icon="cloud-upload-outline"
          title="Cloud Profile Sync"
          subtitle="Requires AAK Cloud Server · Offline accounts stay device-local"
          colors={colors}
          onPress={() => handleComingSoon('Cloud Profile Sync')}
        />
        <ActionRow
          icon="account-sync-outline"
          title="Link Offline Identity Online"
          subtitle="Requires AAK Cloud Server · Bind to multi-device & Premium"
          colors={colors}
          onPress={() => handleComingSoon('Link Offline Identity Online')}
        />
      </AccountGlassCard>

      {isOfflineLocal && showPasswordForm ? (
        <AccountGlassCard>
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Change Offline Password
          </AppText>
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            placeholder="Current password"
            placeholderTextColor={colors.onSurfaceVariant}
            style={[
              styles.input,
              {
                color: colors.onSurface,
                backgroundColor: glass.pillFill,
                borderColor: glass.borderStrong,
              },
            ]}
          />
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="New password (min 6 characters)"
            placeholderTextColor={colors.onSurfaceVariant}
            style={[
              styles.input,
              {
                color: colors.onSurface,
                backgroundColor: glass.pillFill,
                borderColor: glass.borderStrong,
              },
            ]}
          />
          {passwordFeedback ? (
            <SystemText style={styles.errorText}>{passwordFeedback}</SystemText>
          ) : null}
          <TVFocusable
            onPress={handleUpdatePassword}
            borderRadius={14}
            style={[styles.primaryBtn, {backgroundColor: colors.primary}]}>
            <AppText role="labelLargeEmphasized" style={{color: colors.onPrimary}}>
              Update Local Password
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {isOfflineLocal && profile.accountId ? (
        <AccountGlassCard>
          <TVFocusable
            onPress={() => {
              setDeleteError(null);
              setShowDeleteConfirm(v => !v);
            }}
            borderRadius={12}
            style={styles.deleteToggleRow}>
            <MaterialCommunityIcons
              name="account-remove-outline"
              size={20}
              color="#F87171"
            />
            <View style={{flex: 1}}>
              <AppText role="labelLargeEmphasized" style={{color: '#F87171'}}>
                Delete Offline Account
              </AppText>
              <SystemText
                style={[styles.sansSub, {color: colors.onSurfaceVariant}]}>
                Permanently removes this Account ID from this device’s encrypted vault
              </SystemText>
            </View>
          </TVFocusable>

          {showDeleteConfirm ? (
            <View style={{gap: 10}}>
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                secureTextEntry
                placeholder="Confirm with account password"
                placeholderTextColor={colors.onSurfaceVariant}
                style={[
                  styles.input,
                  {
                    color: colors.onSurface,
                    backgroundColor: glass.pillFill,
                    borderColor: 'rgba(248, 113, 113, 0.45)',
                  },
                ]}
              />
              {deleteError ? (
                <SystemText style={styles.errorText}>{deleteError}</SystemText>
              ) : null}
              <TVFocusable
                onPress={handleDeleteLocalAccount}
                borderRadius={14}
                style={[
                  styles.signOutBtn,
                  {
                    backgroundColor: 'rgba(248, 113, 113, 0.14)',
                    borderColor: '#F87171',
                  },
                ]}>
                <AppText role="labelLargeEmphasized" style={{color: '#F87171'}}>
                  Confirm Delete Account
                </AppText>
              </TVFocusable>
            </View>
          ) : null}
        </AccountGlassCard>
      ) : null}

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
            Sign In or Create Offline Account
          </AppText>
        </TVFocusable>
      ) : (
        <TVFocusable
          onPress={() => {
            showAppDialog({
              title: 'Log Out to Guest Mode?',
              message:
                'Your Watch History, Library, Downloads, Providers, Offline Device Activation, and saved Offline Account credentials remain intact so you can log back in anytime.',
              actions: [
                {label: 'Cancel'},
                {
                  label: 'Log Out',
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
            Log Out to Guest Mode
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
  mono = false,
}: {
  label: string;
  value: string;
  colors: any;
  mono?: boolean;
}) {
  return (
    <View style={styles.rowItem}>
      <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
        {label}
      </SystemText>
      <SystemText
        numberOfLines={1}
        style={[
          styles.sansValue,
          {color: colors.onSurface},
          mono ? {fontFamily: MONO_FONT, fontSize: 12.5} : null,
        ]}>
        {value}
      </SystemText>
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
        <SystemText style={[styles.sansSub, {color: colors.onSurfaceVariant}]}>
          {subtitle}
        </SystemText>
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
  sansLabel: {
    fontFamily: SANS_FONT,
    fontSize: 13,
  },
  sansValue: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  sansSub: {
    fontFamily: SANS_FONT,
    fontSize: 12,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 16,
  },
  deleteToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  input: {
    fontFamily: SANS_FONT,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  errorText: {
    fontFamily: SANS_FONT,
    fontSize: 12.5,
    color: '#F87171',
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
