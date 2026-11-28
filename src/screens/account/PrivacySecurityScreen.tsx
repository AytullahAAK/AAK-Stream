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
          title="Preserved Across Erase & Backups"
          body="Erasing local app data clears Watch History, Settings, and Demo Sessions cleanly back to Guest Mode without losing your Device Activation."
          colors={colors}
        />
      </AccountGlassCard>

      <AccountGlassCard>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons
            name="incognito"
            size={22}
            color={AAK_BRAND.accentGold}
          />
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Guest Mode & Local Privacy
          </AppText>
        </View>
        <AppText role="bodySmall" style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
          AAK Stream operates completely locally today ({profile.authMode === 'guest' ? 'Guest Mode active' : 'Demo Profile Preview'}). No account credentials or payment tokens are sent to external servers in this build.
        </AppText>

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
        <AppText
          role="bodySmall"
          style={{color: colors.onSurfaceVariant, lineHeight: 18}}>
          {body}
        </AppText>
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
