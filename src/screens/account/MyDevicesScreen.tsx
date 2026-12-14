import React from 'react';
import {
  Clipboard,
  Platform,
  StyleSheet,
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
import {buildDeviceRecords} from '../../lib/account/accountService';
import {useActivationStore} from '../../lib/activation/deviceActivation';
import {showAppDialog} from '../../lib/zustand/appDialogStore';

type Props = NativeStackScreenProps<SettingsStackParamList, 'MyDevices'>;

export default function MyDevicesScreen({navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const profile = useAccountStore(state => state.profile);
  const activated = useActivationStore(state => state.activated);
  const requestCode = useActivationStore(state => state.requestCode);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);
  const deviceLabel = useActivationStore(state => state.deviceLabel);
  const issuedDateIso = useActivationStore(state => state.issuedDateIso);

  const isSignedIn = profile.authMode !== 'guest';
  const devices = buildDeviceRecords({
    deviceLabel,
    shortDeviceId,
    activated,
    isSignedIn,
    isCloudBacked: profile.isCloudBacked,
  });

  const handleCopyRequestCode = () => {
    if (!requestCode) return;
    Clipboard.setString(requestCode);
    if (Platform.OS === 'android') {
      ToastAndroid.show('Device request code copied', ToastAndroid.SHORT);
    }
  };

  return (
    <AccountScreenLayout
      title="My Devices"
      subtitle="Hardware Activation & Linked Slots"
      badgeText={`${devices.length} Device${devices.length === 1 ? '' : 's'}`}>
      <AccountGlassCard>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons
            name="shield-check-outline"
            size={20}
            color="#34D399"
          />
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Offline Device Binding
          </AppText>
        </View>
        <AppText role="bodySmall" style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
          Your Device Request Code stays identical if you reinstall AAK Stream on
          this exact hardware, so the same Activation Code keeps working here and
          cannot transfer to another phone.
        </AppText>

        {requestCode ? (
          <TVFocusable
            onPress={handleCopyRequestCode}
            borderRadius={14}
            style={[
              styles.codeBox,
              {
                backgroundColor: glass.pillFill,
                borderColor: glass.borderStrong,
              },
            ]}>
            <View style={{flex: 1}}>
              <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
                Device Request Code · Tap to copy
              </AppText>
              <AppText
                role="labelMediumEmphasized"
                numberOfLines={1}
                style={{color: colors.onSurface, fontFamily: 'monospace'}}>
                {requestCode}
              </AppText>
            </View>
            <MaterialCommunityIcons
              name="content-copy"
              size={18}
              color={colors.onSurface}
            />
          </TVFocusable>
        ) : null}

        {issuedDateIso ? (
          <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
            Activation Issued Date: {issuedDateIso}
          </AppText>
        ) : null}
      </AccountGlassCard>

      {devices.map(device => (
        <AccountGlassCard key={device.id}>
          <View style={styles.deviceRow}>
            <View
              style={[
                styles.deviceIcon,
                {
                  backgroundColor: device.isCurrentDevice
                    ? colors.primaryContainer
                    : glass.pillFill,
                },
              ]}>
              <MaterialCommunityIcons
                name={device.platform === 'android_tv' ? 'television' : 'cellphone'}
                size={22}
                color={
                  device.isCurrentDevice
                    ? colors.onPrimaryContainer
                    : colors.onSurface
                }
              />
            </View>

            <View style={{flex: 1, gap: 2}}>
              <View style={styles.titleRow}>
                <AppText
                  role="titleSmallEmphasized"
                  numberOfLines={1}
                  style={{color: colors.onSurface, flexShrink: 1}}>
                  {device.deviceName}
                </AppText>
                {device.isCurrentDevice ? (
                  <View
                    style={[
                      styles.currentPill,
                      {backgroundColor: colors.primaryContainer},
                    ]}>
                    <AppText
                      role="labelSmall"
                      style={{color: colors.onPrimaryContainer}}>
                      This Device
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                ID: {device.shortDeviceId} · {device.lastActiveLabel}
              </AppText>
              <AppText
                role="labelSmall"
                style={{
                  color: device.isCurrentDevice
                    ? '#34D399'
                    : AAK_BRAND.accentGold,
                }}>
                {device.activationStateLabel}
              </AppText>
            </View>
          </View>
        </AccountGlassCard>
      ))}

      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Multi-Device Cloud Registry
        </AppText>
        <AppText role="bodySmall" style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
          Linking phones, tablets, and Android TVs under one AAK account and
          managing remote device slots via AAK Control Center is coming soon in the
          cloud backend release.
        </AppText>
        <TVFocusable
          onPress={() => {
            if (!isSignedIn) {
              navigation.navigate('AccountAuth', {initialTab: 'signin'});
              return;
            }
            showAppDialog({
              title: 'Cloud Device Linking Coming Soon',
              message:
                'Remote device registration and unlink controls will activate once the AAK Control Center server goes live.',
              actions: [{label: 'OK', variant: 'primary'}],
            });
          }}
          borderRadius={14}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: glass.pillFill,
              borderColor: glass.borderStrong,
            },
          ]}>
          <MaterialCommunityIcons
            name="cloud-lock-outline"
            size={18}
            color={colors.onSurface}
          />
          <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
            {isSignedIn ? 'Cloud Linking Coming Soon' : 'Preview Account Linking'}
          </AppText>
        </TVFocusable>
      </AccountGlassCard>
    </AccountScreenLayout>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deviceIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  currentPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
