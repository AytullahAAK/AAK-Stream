import React from 'react';
import {Platform, StyleSheet, Text as SystemText, View} from 'react-native';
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
import {useActivationStore} from '../../lib/activation/deviceActivation';
import {useAccountStore} from '../../lib/zustand/accountStore';

type Props = NativeStackScreenProps<SettingsStackParamList, 'PrivacySecurity'>;

export default function PrivacySecurityScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const activated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);
  const issuedDateIso = useActivationStore(state => state.issuedDateIso);
  const profile = useAccountStore(state => state.profile);

  return (
    <AccountScreenLayout
      title="Privacy & Security"
      subtitle="Device Seal & Data Boundaries">
      <AccountGlassCard>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons
            name="shield-lock-outline"
            size={22}
            color="#34D399"
          />
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Cryptographic Device Activation
          </AppText>
        </View>
        <SecurityPoint
          icon="key-variant"
          title="ECDSA P-256 Public Key Verification"
          body="Activation codes are verified locally against an embedded public key. Private signing keys never ship inside the APK."
          colors={colors}
        />
        <SecurityPoint
          icon="chip"
          title="Android Keystore Hardware Seal"
          body={`Status: ${activated ? `Sealed & Verified (${shortDeviceId})` : 'Pending'}${issuedDateIso ? ` · Issued ${issuedDateIso}` : ''}. Encrypted with non-exportable AES-256-GCM keys isolated from MMKV.`}
          colors={colors}
        />
        <SecurityPoint
          icon="database-lock-outline"
          title="Preserved Across MMKV Erase"
          body="Erasing in-app MMKV data resets Guest UI state and history cleanly while keeping Android Keystore Device Activation intact."
          colors={colors}
        />
      </AccountGlassCard>

      <AccountGlassCard>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons
            name="account-lock-outline"
            size={22}
            color={AAK_BRAND.accentGold}
          />
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Hybrid Account Vault & Boundaries
          </AppText>
        </View>
        <SecurityPoint
          icon="key-chain-variant"
          title="Offline Vault (PBKDF2 + Keystore)"
          body={
            profile.authMode === 'offline_local'
              ? `Signed in offline (${profile.accountId}). Passwords are never stored in plaintext—derived natively with PBKDF2-HMAC-SHA256 (120,000 iterations) inside AES-256-GCM encrypted filesDir storage.`
              : 'Offline Accounts derive credentials natively via PBKDF2-HMAC-SHA256 (120,000 iterations) in AES-256-GCM hardware-sealed filesDir storage. Plaintext passwords are never saved to MMKV, backups, or logs.'
          }
          colors={colors}
        />
        <SecurityPoint
          icon="cellphone-remove"
          title="Reinstall & Clear App Data Behavior"
          body="Offline Accounts are device-local unless linked to the future Cloud Server. Uninstalling AAK Stream or clearing Android OS app storage permanently removes local vault keys and local Account IDs; Device Activation stays recoverable using the same device code."
          colors={colors}
        />
        <SecurityPoint
          icon="cloud-lock-outline"
          title="Cloud Sync, bKash/Nagad & Admin Panel"
          body="Remote authentication tokens, password reset emails, multi-device sync, bKash/Nagad checkout verification, and admin-panel enforcement require the trusted AAK Cloud Server and never run unverified on device."
          colors={colors}
        />

        <TVFocusable
          onPress={() => navigation.navigate('DataManagement', {})}
          borderRadius={14}
          style={[
            styles.navBtn,
            {
              backgroundColor: glass.pillFill,
              borderColor: glass.borderStrong,
            },
          ]}>
          <MaterialCommunityIcons
            name="database-outline"
            size={18}
            color={colors.onSurface}
          />
          <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
            Open Data Management & Backups
          </AppText>
        </TVFocusable>
      </AccountGlassCard>
    </AccountScreenLayout>
  );
}

function SecurityPoint({
  icon,
  title,
  body,
  colors,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  body: string;
  colors: any;
}) {
  return (
    <View style={styles.pointRow}>
      <MaterialCommunityIcons
        name={icon}
        size={18}
        color={colors.primary}
        style={{marginTop: 2}}
      />
      <View style={{flex: 1, gap: 2}}>
        <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
          {title}
        </AppText>
        <SystemText
          style={{
            fontFamily: Platform.select({android: 'sans-serif', ios: 'System'}),
            fontSize: 12.5,
            lineHeight: 18,
            color: colors.onSurfaceVariant,
          }}>
          {body}
        </SystemText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 2,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 4,
  },
});
