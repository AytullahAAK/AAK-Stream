import React, {useState} from 'react';
import {
  Platform,
  StyleSheet,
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

export default function AccountProfileScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const profile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const updateDemoProfile = useAccountStore(state => state.updateDemoProfile);
  const signOutToGuest = useAccountStore(state => state.signOutToGuest);
  const activated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftUsername, setDraftUsername] = useState(profile.username);

  const isGuest = profile.authMode === 'guest';
  const preset = getAvatarPreset(profile.avatarPresetId);
  const initialLetter = (profile.displayName.trim()[0] || 'A').toUpperCase();

  const handleSaveProfile = async () => {
    await updateDemoProfile({
      displayName: draftName,
      username: draftUsername,
    });
    setEditing(false);
    if (Platform.OS === 'android') {
      ToastAndroid.show('Local preview profile updated', ToastAndroid.SHORT);
    }
  };

  return (
    <AccountScreenLayout
      title="Profile Dashboard"
      subtitle={isGuest ? 'Guest Local Session' : `@${profile.username}`}
      badgeText={isGuest ? 'Guest' : 'Demo Preview'}>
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
            <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
              {isGuest ? 'Offline Guest Access' : profile.email}
            </AppText>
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
                  {membership.isEntitled ? 'AAK Premium' : 'Free Membership'}
                </AppText>
              </View>
            </View>
          </View>

          {!isGuest ? (
            <TVFocusable
              onPress={() => {
                setDraftName(profile.displayName);
                setDraftUsername(profile.username);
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
              Sign In or Create Account
            </AppText>
          </TVFocusable>
        ) : null}

        {!isGuest && editing ? (
          <View style={[styles.editSection, {borderTopColor: glass.border}]}>
            <AppText role="labelMediumEmphasized" style={{color: colors.onSurface}}>
              Profile Picture Style
            </AppText>
            <View style={styles.avatarGrid}>
              {ACCOUNT_AVATAR_PRESETS.map(item => {
                const selected = item.id === profile.avatarPresetId;
                return (
                  <TVFocusable
                    key={item.id}
                    onPress={() => updateDemoProfile({avatarPresetId: item.id})}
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
              <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
                Display Name
              </AppText>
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
              <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
                Username
              </AppText>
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

            <TVFocusable
              onPress={handleSaveProfile}
              borderRadius={14}
              style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
              <AppText role="labelLargeEmphasized" style={{color: colors.onPrimary}}>
                Save Demo Profile
              </AppText>
            </TVFocusable>
          </View>
        ) : null}
      </AccountGlassCard>

      {/* Account Information */}
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Account Information
        </AppText>
        <InfoLine
          label="Session Mode"
          value={
            profile.authMode === 'guest'
              ? 'Guest (Offline)'
              : profile.authMode === 'demo_google'
                ? 'Google UI Preview (Local)'
                : 'Email Demo Preview (Local)'
          }
          colors={colors}
        />
        <InfoLine
          label="Username"
          value={`@${profile.username}`}
          colors={colors}
        />
        <InfoLine
          label="Membership Status"
          value={
            membership.isEntitled
              ? 'AAK Premium Active'
              : 'Free Tier · Premium Coming Soon'
          }
          colors={colors}
        />
        <InfoLine
          label="Hardware Activation"
          value={activated ? `Verified (${shortDeviceId})` : 'Pending'}
          colors={colors}
        />
      </AccountGlassCard>

      {/* Quick Destinations */}
      <AccountGlassCard style={{padding: 8, gap: 4}}>
        <NavRow
          icon="crown-outline"
          iconColor={AAK_BRAND.accentGold}
          title="AAK Premium"
          subtitle="Plans, comparison & billing status"
          colors={colors}
          onPress={() => navigation.navigate('AAKPremium')}
        />
        <NavRow
          icon="account-cog-outline"
          title="Manage Account"
          subtitle="Identity, cloud readiness & session actions"
          colors={colors}
          onPress={() => navigation.navigate('AccountManage')}
        />
        <NavRow
          icon="cellphone-link"
          title="My Devices"
          subtitle="Offline activated hardware & cloud slots"
          colors={colors}
          onPress={() => navigation.navigate('MyDevices')}
        />
        <NavRow
          icon="shield-lock-outline"
          title="Privacy & Security"
          subtitle="Keystore protection & guest data separation"
          colors={colors}
          onPress={() => navigation.navigate('PrivacySecurity')}
        />
        {!isGuest ? (
          <NavRow
            icon="logout"
            iconColor="#F87171"
            title="Sign Out"
            subtitle="Return to Guest Mode with local data intact"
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
}: {
  label: string;
  value: string;
  colors: any;
}) {
  return (
    <View style={styles.infoLine}>
      <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
        {label}
      </AppText>
      <AppText role="labelMediumEmphasized" style={{color: colors.onSurface}}>
        {value}
      </AppText>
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
        size={21}
        color={iconColor ?? colors.onSurface}
      />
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
    marginTop: 2,
  },
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
  },
  editSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 10,
  },
  avatarGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  avatarChoice: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: {
    gap: 4,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  infoLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
    gap: 12,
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
