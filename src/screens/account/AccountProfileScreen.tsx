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
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {
  ACCOUNT_AVATAR_PRESETS,
  getAvatarPreset,
} from '../../lib/account/accountService';
import {useActivationStore} from '../../lib/activation/deviceActivation';

type Props = NativeStackScreenProps<SettingsStackParamList, 'AccountProfile'>;

const SANS_FONT = Platform.select({android: 'sans-serif', ios: 'System'});
const MONO_FONT = Platform.select({android: 'monospace', ios: 'Courier'});

export default function AccountProfileScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const profile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const updateProfile = useAccountStore(state => state.updateProfile);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const activated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftUsername, setDraftUsername] = useState(profile.username);
  const [draftEmail, setDraftEmail] = useState(profile.email);
  const [editError, setEditError] = useState<string | null>(null);

  const isGuest = profile.authMode === 'guest';
  const preset = getAvatarPreset(profile.avatarPresetId);
  const initialLetter = (profile.displayName.trim()[0] || 'A').toUpperCase();

  const handleCopyAccountId = () => {
    if (!profile.accountId) return;
    Clipboard.setString(profile.accountId);
    if (Platform.OS === 'android') {
      ToastAndroid.show(`Account ID copied: ${profile.accountId}`, ToastAndroid.SHORT);
    }
  };

  const handleSaveProfile = async () => {
    setEditError(null);
    try {
      await updateProfile({
        displayName: draftName,
        username: draftUsername,
        email: draftEmail,
      });
      setEditing(false);
      if (Platform.OS === 'android') {
        ToastAndroid.show('Profile updated securely', ToastAndroid.SHORT);
      }
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update profile');
    }
  };

  return (
    <AccountScreenLayout
      title="Profile Dashboard"
      subtitle={isGuest ? 'Guest Local Session' : `@${profile.username}`}
      badgeText={
        isGuest
          ? 'Guest'
          : profile.isCloudBacked
            ? 'Cloud Synced'
            : 'Offline Account'
      }>
      {/* Identity Card */}
      <AccountGlassCard>
        <View style={styles.topIdentity}>
          <View
            style={[
              styles.largeAvatar,
              {
                backgroundColor: isGuest ? glass.pillFill : preset.gradientStart,
                borderColor: membership.isEntitled
                  ? AAK_BRAND.accentGold
                  : glass.borderStrong,
              },
            ]}>
            {isGuest ? (
              <MaterialCommunityIcons
                name="account-outline"
                size={34}
                color={colors.onSurface}
              />
            ) : (
              <AppText
                role="headlineSmallEmphasized"
                style={{color: '#F4F2ED'}}>
                {initialLetter}
              </AppText>
            )}
          </View>

          <View style={{flex: 1, gap: 4}}>
            <AppText
              role="titleLargeEmphasized"
              style={{color: colors.onSurface}}>
              {profile.displayName}
            </AppText>
            <SystemText style={[styles.sansSub, {color: colors.onSurfaceVariant}]}>
              {isGuest
                ? 'Guest Access · No persistent Account ID'
                : profile.email || profile.joinedLabel}
            </SystemText>
            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.miniPill,
                  {
                    backgroundColor: membership.isEntitled
                      ? AAK_BRAND.accentGold
                      : glass.pillFill,
                    borderColor: glass.border,
                  },
                ]}>
                <MaterialCommunityIcons
                  name={membership.isEntitled ? 'crown' : 'star-outline'}
                  size={12}
                  color={membership.isEntitled ? '#1A1305' : colors.onSurface}
                />
                <AppText
                  role="labelSmall"
                  style={{
                    color: membership.isEntitled ? '#1A1305' : colors.onSurface,
                  }}>
                  {membership.isEntitled ? 'AAK Premium' : 'Free Tier'}
                </AppText>
              </View>
            </View>
          </View>

          {!isGuest ? (
            <TVFocusable
              onPress={() => {
                setEditError(null);
                setDraftName(profile.displayName);
                setDraftUsername(profile.username);
                setDraftEmail(profile.email);
                setEditing(v => !v);
              }}
              borderRadius={14}
              style={[
                styles.editPill,
                {
                  backgroundColor: glass.pillFill,
                  borderColor: glass.borderStrong,
                },
              ]}>
              <MaterialCommunityIcons
                name={editing ? 'close' : 'pencil-outline'}
                size={16}
                color={colors.onSurface}
              />
              <AppText role="labelMedium" style={{color: colors.onSurface}}>
                {editing ? 'Cancel' : 'Edit'}
              </AppText>
            </TVFocusable>
          ) : null}
        </View>

        {!isGuest && profile.accountId ? (
          <TVFocusable
            onPress={handleCopyAccountId}
            accessibilityLabel={`Copy Account ID ${profile.accountId}`}
            borderRadius={14}
            style={[
              styles.accountIdBox,
              {
                backgroundColor: isDark
                  ? 'rgba(10, 14, 22, 0.72)'
                  : 'rgba(255, 252, 246, 0.80)',
                borderColor: glass.border,
              },
            ]}>
            <View style={{flex: 1, gap: 2}}>
              <SystemText
                style={[styles.sansMiniLabel, {color: colors.onSurfaceVariant}]}>
                UNIQUE ACCOUNT ID · TAP TO COPY
              </SystemText>
              <SystemText
                selectable={true}
                style={[styles.monoId, {color: colors.onSurface}]}>
                {profile.accountId}
              </SystemText>
            </View>
            <MaterialCommunityIcons
              name="content-copy"
              size={18}
              color={colors.onSurfaceVariant}
            />
          </TVFocusable>
        ) : null}

        {isGuest ? (
          <TVFocusable
            onPress={() => navigation.navigate('AccountAuth', {initialTab: 'signin'})}
            borderRadius={16}
            style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
            <MaterialCommunityIcons
              name="login"
              size={18}
              color={colors.onPrimary}
            />
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              Sign In or Create Offline Account
            </AppText>
          </TVFocusable>
        ) : null}

        {!isGuest && editing ? (
          <View style={[styles.editSection, {borderTopColor: glass.border}]}>
            <AppText role="labelMediumEmphasized" style={{color: colors.onSurface}}>
              Profile Avatar Style
            </AppText>
            <View style={styles.avatarGrid}>
              {ACCOUNT_AVATAR_PRESETS.map(item => {
                const selected = item.id === profile.avatarPresetId;
                return (
                  <TVFocusable
                    key={item.id}
                    onPress={() => updateProfile({avatarPresetId: item.id})}
                    borderRadius={16}
                    style={[
                      styles.avatarChoice,
                      {
                        backgroundColor: item.gradientStart,
                        borderColor: selected ? '#F4F2ED' : 'transparent',
                        borderWidth: selected ? 2 : 0,
                      },
                    ]}>
                    <MaterialCommunityIcons
                      name={item.iconName as any}
                      size={18}
                      color="#F4F2ED"
                    />
                  </TVFocusable>
                );
              })}
            </View>

            <View style={styles.fieldGroup}>
              <SystemText style={[styles.sansMiniLabel, {color: colors.onSurfaceVariant}]}>
                Display Name
              </SystemText>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Display name"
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
            </View>

            <View style={styles.fieldGroup}>
              <SystemText style={[styles.sansMiniLabel, {color: colors.onSurfaceVariant}]}>
                Username
              </SystemText>
              <TextInput
                value={draftUsername}
                onChangeText={setDraftUsername}
                autoCapitalize="none"
                placeholder="username"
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
            </View>

            <View style={styles.fieldGroup}>
              <SystemText style={[styles.sansMiniLabel, {color: colors.onSurfaceVariant}]}>
                Email Address (optional)
              </SystemText>
              <TextInput
                value={draftEmail}
                onChangeText={setDraftEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="name@example.com"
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
            </View>

            {editError ? (
              <SystemText style={styles.errorText}>{editError}</SystemText>
            ) : null}

            <TVFocusable
              onPress={handleSaveProfile}
              borderRadius={14}
              style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
              <AppText role="labelLargeEmphasized" style={{color: colors.onPrimary}}>
                Save Profile
              </AppText>
            </TVFocusable>
          </View>
        ) : null}
      </AccountGlassCard>

      {/* Account Information (Distinct Identities Clearly Shown) */}
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Identity & Account Breakdown
        </AppText>
        <InfoLine
          label="Account Mode"
          value={
            profile.authMode === 'guest'
              ? 'Guest Mode (No Account)'
              : profile.authMode === 'offline_local'
                ? 'Offline Local Account'
                : 'Online Cloud Account'
          }
          colors={colors}
        />
        <InfoLine
          label="Account ID"
          value={profile.accountId ?? 'Not created (Guest)'}
          colors={colors}
          mono={Boolean(profile.accountId)}
        />
        <InfoLine
          label="Sync Boundary"
          value={
            profile.syncStatus === 'synced'
              ? 'Cloud Synced'
              : profile.syncStatus === 'local_only'
                ? 'Local Device Only'
                : 'Local App Data'
          }
          colors={colors}
        />
        <InfoLine
          label="Membership Status"
          value={
            membership.isEntitled
              ? 'AAK Premium Active'
              : 'Free Tier · Backend Pending'
          }
          colors={colors}
        />
        <InfoLine
          label="Device Activation"
          value={activated ? `Hardware Sealed (${shortDeviceId})` : 'Pending'}
          colors={colors}
        />
      </AccountGlassCard>

      {/* Quick Destinations */}
      <AccountGlassCard style={{padding: 8, gap: 4}}>
        <NavRow
          icon="crown-outline"
          iconColor={AAK_BRAND.accentGold}
          title="AAK Premium"
          subtitle="Plans, bKash/Nagad readiness & billing status"
          colors={colors}
          onPress={() => navigation.navigate('AAKPremium')}
        />
        <NavRow
          icon="account-cog-outline"
          title="Manage Account"
          subtitle="Account ID, password, local delete & cloud readiness"
          colors={colors}
          onPress={() => navigation.navigate('AccountManage')}
        />
        <NavRow
          icon="cellphone-link"
          title="My Devices"
          subtitle="Hardware activation identity vs account slots"
          colors={colors}
          onPress={() => navigation.navigate('MyDevices')}
        />
        <NavRow
          icon="shield-lock-outline"
          title="Privacy & Security"
          subtitle="Keystore vault encryption & storage boundaries"
          colors={colors}
          onPress={() => navigation.navigate('PrivacySecurity')}
        />
        {!isGuest ? (
          <NavRow
            icon="logout"
            iconColor="#F87171"
            title="Log Out"
            subtitle="Return to Guest Mode · Keep saved account & history"
            colors={colors}
            onPress={async () => {
              await signOutToGuest();
              navigation.goBack();
            }}
          />
        ) : null}
      </AccountGlassCard>
    </AccountScreenLayout>
  );
}

function InfoLine({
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
    <View style={styles.infoRow}>
      <SystemText style={[styles.sansInfoLabel, {color: colors.onSurfaceVariant}]}>
        {label}
      </SystemText>
      <SystemText
        numberOfLines={1}
        style={[
          styles.sansInfoVal,
          {color: colors.onSurface},
          mono ? {fontFamily: MONO_FONT, fontSize: 12.5} : null,
        ]}>
        {value}
      </SystemText>
    </View>
  );
}

function NavRow({
  icon,
  iconColor,
  title,
  subtitle,
  colors,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor?: string;
  title: string;
  subtitle: string;
  colors: any;
  onPress: () => void;
}) {
  return (
    <TVFocusable onPress={onPress} borderRadius={16} style={styles.navRow}>
      <MaterialCommunityIcons
        name={icon}
        size={22}
        color={iconColor ?? colors.onSurface}
      />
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
  topIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  largeAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  accountIdBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sansSub: {
    fontFamily: SANS_FONT,
    fontSize: 12.5,
    lineHeight: 17,
  },
  sansMiniLabel: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  monoId: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  editSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 10,
  },
  avatarGrid: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  avatarChoice: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: {
    gap: 5,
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
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 3,
  },
  sansInfoLabel: {
    fontFamily: SANS_FONT,
    fontSize: 13,
  },
  sansInfoVal: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 16,
  },
});
