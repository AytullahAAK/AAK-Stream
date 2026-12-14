import {SettingsSearchScrollView} from '../../components/ui/SettingsSearchTarget';
import {useFocusEffect} from '@react-navigation/native';
import {
  View,
  ToastAndroid,
  BackHandler,
  findNodeHandle,
} from 'react-native';
import React, {useState, useRef, useCallback} from 'react';
import {settingsStorage} from '../../lib/storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isColorDark} from '../../theme/tokens';
import AakBrandMark from '../../components/AakBrandMark';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import SettingsRow from '../../components/ui/SettingsRow';
import SettingsSection from '../../components/ui/SettingsSection';
import SettingsSwitchRow from '../../components/ui/SettingsSwitchRow';
import AppText from '../../components/ui/Text';
import LoadingIndicator from '../../components/ui/LoadingIndicator';
import {
  isDetailedLoggingEnabled,
  setDetailedLogging,
  shareLogs,
  clearLogs,
} from '../../lib/logging/vegaLog';
import {
  checkForAppUpdate,
  handleUpdateChannelChange,
  promptAvailableUpdateDialog,
} from '../../lib/services/appUpdateService';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import AppUpdateExperienceCard from '../../components/settings/AppUpdateExperienceCard';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';

export const checkForUpdate = async (
  setUpdateLoading: React.Dispatch<React.SetStateAction<boolean>>,
  _autoDownload: boolean,
  showToast: boolean = true,
) => {
  setUpdateLoading(true);
  try {
    const outcome = await checkForAppUpdate({force: true});
    if (outcome.status === 'available' && outcome.update) {
      promptAvailableUpdateDialog(outcome.update);
    } else if (outcome.status === 'error') {
      if (showToast) {
        ToastAndroid.show(
          outcome.errorMessage || 'Failed to check for updates',
          ToastAndroid.SHORT,
        );
      }
    } else if (showToast) {
      ToastAndroid.show('AAK Stream is up to date', ToastAndroid.SHORT);
    }
  } finally {
    setUpdateLoading(false);
  }
};

const About = ({navigation}: any) => {
  const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
  const colors = useM3Colors();
  const isDark = isColorDark(colors?.background || colors?.surface);
  const floatingTabBarInset = useFloatingTabBarInset();
  const backRef = useRef<View>(null);
  const autoDownloadRef = useRef<View>(null);
  const [backHandle, setBackHandle] = useState<number | null>(null);
  const [autoDownloadHandle, setAutoDownloadHandle] = useState<number | null>(null);
  const [autoDownload, setAutoDownload] = useState(
    settingsStorage.isAutoDownloadEnabled(),
  );
  const [updateChannel, setUpdateChannel] = useState(() => settingsStorage.getUpdateChannel());
  const [autoCheckUpdate, setAutoCheckUpdate] = useState<boolean>(
    settingsStorage.isAutoCheckUpdateEnabled(),
  );
  const [detailedLogging, setDetailedLoggingState] = useState(
    isDetailedLoggingEnabled,
  );
  const [exportingLogs, setExportingLogs] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);

  const handleClearLogs = async () => {
    setClearingLogs(true);
    try {
      await clearLogs();
      ToastAndroid.show('Logs cleared', ToastAndroid.SHORT);
    } catch (error: any) {
      ToastAndroid.show(error?.message || 'Could not clear logs', ToastAndroid.SHORT);
    } finally {
      setClearingLogs(false);
    }
  };

  const exportLogs = async () => {
    setExportingLogs(true);
    try {
      const device = useRemoteStore.getState().connectedDevice;
      await shareLogs(
        device
          ? `Receiver ${device.type}: ${[device.manufacturer, device.model, device.name]
              .filter(Boolean)
              .join(' ')}`
          : undefined,
      );
    } catch (error: any) {
      ToastAndroid.show(
        error?.message || 'Could not export logs',
        ToastAndroid.SHORT,
      );
    } finally {
      setExportingLogs(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (!isTV) {
        return;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (navigation?.canGoBack?.()) {
          navigation.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [navigation]),
  );

  return (
    <TVFocusGuide autoFocus={true} trapFocusRight={true} trapFocusDown={true} style={{flex: 1}}>
      <SettingsSearchScrollView
        focusable={false}
        accessible={false}
        style={{flex: 1, backgroundColor: colors.background}}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 40 + floatingTabBarInset,
        }}
        showsVerticalScrollIndicator={false}>
        <View className="mb-6">
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 8}}>
            <TVFocusable
              ref={backRef}
              onLayout={() => setBackHandle(findNodeHandle(backRef.current))}
              nextFocusDown={autoDownloadHandle}
              hasTVPreferredFocus={isTV}
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              borderRadius={24}
              style={{
                alignItems: 'center',
                height: 48,
                justifyContent: 'center',
                marginRight: 8,
                width: 48,
              }}>
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={colors.onBackground}
              />
            </TVFocusable>
            <AppText
              role="headlineSmall"
              className="text-m3-on-background">
              {isPlayStore ? 'About AAK Stream' : 'About & updates'}
            </AppText>
          </View>
          <AppText role="bodyMedium" style={{color: colors.onSurfaceVariant, marginLeft: 8}}>
            {isPlayStore ? 'App information' : 'Build status and release channel'}
          </AppText>
        </View>

        <View
          accessibilityLabel="AAK Stream"
          style={{
            alignItems: 'center',
            backgroundColor: isDark
              ? colors.surfaceContainerLow
              : colors.surfaceContainerLowest,
            borderRadius: 20,
            marginBottom: 16,
            paddingHorizontal: 20,
            paddingVertical: 20,
          }}>
          <AakBrandMark size="lg" showWordmark />
        </View>

        {!isPlayStore ? (
          <>
            <AppUpdateExperienceCard
              updateChannel={updateChannel}
              autoDownloadEnabled={autoDownload}
              onSelectChannel={channel => {
                setUpdateChannel(channel);
                void handleUpdateChannelChange(channel).catch(() => {});
              }}
            />
            <SettingsSection title="Update preferences">
              <SettingsSwitchRow
                ref={autoDownloadRef}
                nextFocusUp={backHandle}
                title="Download updates in AAK Stream"
                description="Download releases in AAK Stream when you select Update"
                value={autoDownload}
                onValueChange={next => {
                  setAutoDownload(next);
                  settingsStorage.setAutoDownloadEnabled(next);
                }}
              />
              <SettingsSwitchRow
                title="Check on startup"
                description="Show prompts for optional updates when AAK Stream opens (mandatory updates always check automatically)"
                value={autoCheckUpdate}
                divider={false}
                onValueChange={next => {
                  setAutoCheckUpdate(next);
                  settingsStorage.setAutoCheckUpdateEnabled(next);
                }}
              />
            </SettingsSection>
          </>
        ) : (
          <SettingsSection title="App">
            <SettingsRow
              title="Version"
              description={`AAK Stream ${Application.nativeApplicationVersion || ''}`}
              icon="information-outline"
              divider={false}
            />
          </SettingsSection>
        )}

        {!isTV && (
          <SettingsSection title="Troubleshooting">
            <SettingsSwitchRow
              title="Detailed logging"
              description="Records more detail for bug reports. Keeps up to 2 MB of logs. Turns off after 24 hours."
              value={detailedLogging}
              onValueChange={next => {
                setDetailedLoggingState(next);
                setDetailedLogging(next);
              }}
            />
            <SettingsRow
              title="Export logs"
              description="Share recent app logs with the developer. Links and sign-in data are removed."
              icon="file-document-outline"
              trailing={
                exportingLogs ? <LoadingIndicator size={14} /> : undefined
              }
              onPress={exportingLogs || clearingLogs ? undefined : exportLogs}
            />
            <SettingsRow
              title="Clear logs"
              description="Clear old logs before reproducing a problem."
              icon="delete-outline"
              divider={false}
              trailing={clearingLogs ? <LoadingIndicator size={14} /> : undefined}
              onPress={clearingLogs || exportingLogs ? undefined : handleClearLogs}
            />
          </SettingsSection>
        )}
      </SettingsSearchScrollView>
    </TVFocusGuide>
  );
};

export default About;
