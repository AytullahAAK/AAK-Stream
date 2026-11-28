import {SettingsSearchScrollView} from '../../components/ui/SettingsSearchTarget';
import {useFocusEffect} from '@react-navigation/native';
import {View, ToastAndroid, BackHandler, findNodeHandle} from 'react-native';
// import pkg from '../../../package.json';
import React, {useState, useRef, useCallback} from 'react';
import {settingsStorage} from '../../lib/storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import AakBrandMark from '../../components/AakBrandMark';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import SettingsChoiceDialog from '../../components/ui/SettingsChoiceDialog';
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
import {useAppUpdateStore} from '../../lib/zustand/appUpdateStore';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import AppUpdateExperienceCard from '../../components/settings/AppUpdateExperienceCard';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';

// handle check for update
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

const updateChannels = [
  {value: 'stable', label: 'Stable', description: 'Receive stable releases only.'},
  {value: 'beta', label: 'Beta', description: 'Receive stable releases and prereleases.'},
] as const;

const About = ({navigation}: any) => {
  const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const floatingTabBarInset = useFloatingTabBarInset();
  const backRef = useRef<View>(null);
  const autoDownloadRef = useRef<View>(null);
  const [backHandle, setBackHandle] = useState<number | null>(null);
  const [autoDownloadHandle, setAutoDownloadHandle] = useState<number | null>(null);
  const [updateLoading, setUpdateLoading] = useState(false);
  const [autoDownload, setAutoDownload] = useState(
    settingsStorage.isAutoDownloadEnabled(),
  );
  const [channelChooserOpen, setChannelChooserOpen] = useState(false);
  const [updateChannel, setUpdateChannel] = useState(() => settingsStorage.getUpdateChannel());
  const [autoCheckUpdate, setAutoCheckUpdate] = useState<boolean>(
    settingsStorage.isAutoCheckUpdateEnabled(),
  );
  const [detailedLogging, setDetailedLoggingState] = useState(
    isDetailedLoggingEnabled,
  );
  const [exportingLogs, setExportingLogs] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);
  const updateStatus = useAppUpdateStore(state => state.status);
  const availableUpdate = useAppUpdateStore(state => state.availableUpdate);
  const updateErrorMessage = useAppUpdateStore(state => state.errorMessage);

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

  // Register only while this screen is focused. A hidden screen in a
  // mounted tab or stack must not swallow back presses.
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
        style={{flex: 1, backgroundColor: 'transparent'}}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 40 + floatingTabBarInset,
        }}
        showsVerticalScrollIndicator={false}>
        <View className="mb-7">
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 12}}>
            <TVFocusable
              ref={backRef}
              onLayout={() => setBackHandle(findNodeHandle(backRef.current))}
              nextFocusDown={autoDownloadHandle}
              hasTVPreferredFocus={isTV}
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              borderRadius={22}
              style={{
                alignItems: 'center',
                height: 44,
                justifyContent: 'center',
                marginRight: 10,
                width: 44,
              }}>
              <MaterialCommunityIcons
                name="arrow-left"
                size={28}
                color={colors.onBackground}
              />
            </TVFocusable>
            <AppText
              role="headlineLargeEmphasized"
              className="text-m3-on-background">
              {isPlayStore ? 'About AAK Stream' : 'About & updates'}
            </AppText>
          </View>
          <AppText role="bodyLarge" className="mt-1 text-m3-on-surface-variant">
            {isPlayStore ? 'App information' : 'App information and updates'}
          </AppText>
        </View>

        <View
          style={{
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerLow,
            borderColor: glass.border,
            borderRadius: 24,
            borderWidth: 1,
            marginBottom: 16,
            paddingHorizontal: 20,
            paddingVertical: 20,
          }}>
          <AakBrandMark size="lg" showWordmark />
          <View
            style={{
              backgroundColor: glass.pillFill,
              borderColor: glass.border,
              borderRadius: 999,
              borderWidth: 1,
              marginTop: 12,
              paddingHorizontal: 12,
              paddingVertical: 4,
            }}>
            <AppText
              role="labelMediumEmphasized"
              style={{color: colors.onSurfaceVariant}}>
              {`Build ${Application.nativeApplicationVersion || '1.0'}`}
            </AppText>
          </View>
        </View>

        {!isPlayStore && (
          <AppUpdateExperienceCard
            updateChannel={updateChannel}
            autoDownloadEnabled={autoDownload}
            onSelectChannel={channel => {
              setUpdateChannel(channel);
              void handleUpdateChannelChange(channel).catch(() => {});
            }}
          />
        )}

        <SettingsSection title="App">
          <SettingsRow
            title="Version"
            description={`AAK Stream ${Application.nativeApplicationVersion || ''}`}
            icon="information-outline"
            divider={isPlayStore}
          />

          {!isPlayStore && (
            <>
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
                description="Look for a new release when AAK Stream opens"
                value={autoCheckUpdate}
                onValueChange={next => {
                  setAutoCheckUpdate(next);
                  settingsStorage.setAutoCheckUpdateEnabled(next);
                }}
              />
              <SettingsRow
                title="Update channel"
                description={updateChannel === 'beta' ? 'Beta' : 'Stable'}
                icon="source-branch"
                onPress={() => setChannelChooserOpen(true)}
              />
              <SettingsRow
                title="Check for updates"
                description={
                  updateStatus === 'available' && availableUpdate
                    ? `Update available: v${availableUpdate.version} · Tap to view changelog`
                    : updateStatus === 'ready_to_install' && availableUpdate
                      ? `Verified v${availableUpdate.version} ready to install`
                      : updateStatus === 'error' && updateErrorMessage
                        ? updateErrorMessage
                        : updateStatus === 'up_to_date'
                          ? `AAK Stream v${Application.nativeApplicationVersion || ''} is up to date`
                          : 'Compare this build with the latest GitHub release'
                }
                icon="update"
                divider={false}
                trailing={
                  updateLoading || updateStatus === 'checking' ? (
                    <LoadingIndicator size={14} />
                  ) : undefined
                }
                onPress={
                  updateLoading
                    ? undefined
                    : () => checkForUpdate(setUpdateLoading, autoDownload, true)
                }
              />
            </>
          )}
        </SettingsSection>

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
      {!isPlayStore && channelChooserOpen && (
        <SettingsChoiceDialog
          title="Update channel"
          choices={updateChannels}
          selected={updateChannel}
          onDismiss={() => setChannelChooserOpen(false)}
          onSelect={channel => {
            setUpdateChannel(channel);
            setChannelChooserOpen(false);
            void handleUpdateChannelChange(channel).catch(() => {});
          }}
        />
      )}
    </TVFocusGuide>
  );
};

export default About;
