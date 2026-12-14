import ScreenSafeArea from '../../components/ui/ScreenSafeArea';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {
  ScrollView,
  View,
  Keyboard,
  TextInput,
  BackHandler,
} from 'react-native';
import React, {useCallback, useMemo} from 'react';
import {
  settingsStorage,
  extensionStorage,
} from '../../lib/storage';
import {extensionManager} from '../../lib/services/ExtensionManager';
import {getThemeFromColors} from '../../theme/tokens';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {
  NativeStackScreenProps,
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import {SettingsStackParamList, TabStackParamList} from '../../App';
import {MaterialIcons} from '@expo/vector-icons';
import {
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';
import useNavigationPreferencesStore from '../../lib/zustand/navigationPreferencesStore';
import AakBrandMark from '../../components/AakBrandMark';
import DnsPreference from './components/DnsPreference';
import Button from '../../components/ui/Button';
import SettingsRow from '../../components/ui/SettingsRow';
import SettingsSection from '../../components/ui/SettingsSection';
import AppText from '../../components/ui/Text';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import {useResponsiveLayout} from '../../lib/layout/responsive';
import Constants from 'expo-constants';
import {searchSettings} from './settingsSearch';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import BackToTopButton, {useBackToTopControl} from '../../components/BackToTopButton';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {useActivationStore} from '../../lib/activation/deviceActivation';
type Props = NativeStackScreenProps<SettingsStackParamList, 'Settings'>;

const Settings = ({navigation}: Props) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [sourcesTick, setSourcesTick] = React.useState(0);
  const [searchHistory, setSearchHistory] = React.useState(
    () => settingsStorage.getSettingsSearchHistory(),
  );
  const searchInputRef = React.useRef<TextInput>(null);
  const saveSearch = () => {
    const query = searchQuery.trim();
    if (!query) return;

    const next = [
      query,
      ...searchHistory.filter(item => item.toLowerCase() !== query.toLowerCase()),
    ].slice(0, 10);
    settingsStorage.setSettingsSearchHistory(next);
    setSearchHistory(next);
  };
  const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
  const searching = searchQuery.trim().length > 0;
  const results = useMemo(
    () => (searching ? searchSettings(searchQuery, {isTV, isPlayStore}) : []),
    [isPlayStore, searchQuery, searching],
  );
  const providerManagerRowRef = React.useRef<View>(null);
  const tabNavigation =
    useNavigation<NativeStackNavigationProp<TabStackParamList>>();
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const floatingTabBarInset = useFloatingTabBarInset();
  const {contentMaxWidth, uiScale} = useResponsiveLayout(isTV);
  const horizontalPad = Math.round(16 * uiScale);
  const scrollRef = React.useRef<ScrollView>(null);
  const {showBackToTop, handleBackToTopScroll} = useBackToTopControl(260);
  const zendaSourceConnected = React.useMemo(() => {
    void sourcesTick;
    return extensionStorage
      .getProviderSources()
      .some(source => source.author.toLowerCase() === 'zenda-cross');
  }, [sourcesTick]);
  useFocusEffect(
    useCallback(() => {
      setSourcesTick(value => value + 1);
    }, []),
  );
  const handleConnectZendaCross = useCallback(() => {
    extensionManager.ensureBuiltInZendaCrossSource(true);
    setSourcesTick(value => value + 1);
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('virtualKey', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    navigation.navigate('Extensions');
  }, [navigation]);
  const provider = useBrowsingProvider();
  const installedProviders = useVisibleInstalledProviders();
  const hideDownloadsTab = useNavigationPreferencesStore(
    state => state.hideDownloadsTab,
  );
  const accountProfile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const deviceActivated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

  useFocusEffect(
    useCallback(() => {
      const currentlyFocusedInput = () =>
        (TextInput as any).currentlyFocusedInput?.() ||
        (TextInput as any).State?.currentlyFocusedInput?.();

      const backAction = () => {
        const currentlyFocused = currentlyFocusedInput();
        if (currentlyFocused || Keyboard.isVisible()) {
          (currentlyFocused as any)?.blur?.();
          Keyboard.dismiss();
          if (!isTV) setSearchFocused(false);
          return true;
        }
        // Touch devices have no other way out of the search panel, and the tab
        // navigator would otherwise take the press.
        if (!isTV) {
          if (searchFocused) {
            setSearchFocused(false);
            return true;
          }
          if (searching) {
            setSearchQuery('');
            return true;
          }
          return false;
        }
        if (navigation.canGoBack()) {
          navigation.goBack();
          return true;
        }
        tabNavigation.navigate('HomeStack');
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        backAction,
      );
      return () => {
        backHandler.remove();
        setSearchFocused(false);
      };
    }, [isTV, navigation, searching, searchFocused, tabNavigation]),
  );

  return (
    <ScreenSafeArea style={{backgroundColor: 'transparent'}}>
      <TVFocusGuide
        autoFocus={true}
        trapFocusRight={true}
        trapFocusDown={true}
        style={{flex: 1}}>
        <ScrollView
          ref={scrollRef}
          focusable={false}
          accessible={false}
          style={{flex: 1, backgroundColor: 'transparent'}}
          showsVerticalScrollIndicator={false}
          onScroll={event =>
            handleBackToTopScroll(event.nativeEvent.contentOffset.y)
          }
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          bounces={true}
          overScrollMode="always"
          contentContainerStyle={{
            paddingTop: 12,
            paddingBottom: 24 + floatingTabBarInset,
            flexGrow: 1,
          }}>
          <View
            style={{
              alignSelf: 'center',
              maxWidth: isTV ? undefined : contentMaxWidth,
              paddingBottom: 16,
              paddingHorizontal: horizontalPad,
              width: '100%',
            }}>
            <AppText
              role="headlineMedium"
              style={{color: colors.onBackground, marginBottom: 18, marginLeft: 4}}>
              Settings
            </AppText>

            <View
              style={{
                alignItems: 'center',
                backgroundColor: glass.fillStrong,
                borderColor: glass.border,
                borderWidth: 1,
                borderRadius: 28,
                flexDirection: 'row',
                marginBottom: 20,
                minHeight: 52,
                paddingHorizontal: 16,
              }}>
              <MaterialIcons name="search" size={22} color={colors.onSurfaceVariant} />
              <TextInput
                ref={searchInputRef}
                accessibilityLabel="Search settings"
                onFocus={() => setSearchFocused(true)}
                onBlur={() => {
                  if (!isTV) setSearchFocused(false);
                }}
                onSubmitEditing={saveSearch}
                autoCorrect={false}
                onChangeText={setSearchQuery}
                placeholder="Search settings"
                placeholderTextColor={colors.onSurfaceVariant}
                returnKeyType="search"
                style={{color: colors.onSurface, flex: 1, fontSize: 16, paddingHorizontal: 10}}
                value={searchQuery}
              />
              {searchQuery.length > 0 && (
                <TVFocusable
                  accessibilityLabel="Clear settings search"
                  accessibilityRole="button"
                  onPress={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  style={{alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44}}>
                  <MaterialIcons name="close" size={22} color={colors.onSurfaceVariant} />
                </TVFocusable>
              )}
            </View>
            {searching ? (
              results.length > 0 ? (
                <SettingsSection title="Search results">
                  {results.map((result, index) => result.route === 'Settings' ? (
                    <DnsPreference key={result.label} />
                  ) : (
                    <SettingsRow
                      key={result.label}
                      title={result.label}
                      description={result.page}
                      divider={index < results.length - 1}
                      onPress={() => {
                        saveSearch();
                        Keyboard.dismiss();
                        switch (result.route) {
                          case 'Settings':
                          case 'Extensions':
                          case 'DownloadsStack':
                          case 'PlayerControlSettings':
                          case 'AccountProfile':
                          case 'AccountAuth':
                          case 'AccountManage':
                          case 'AAKPremium':
                          case 'MyDevices':
                          case 'PrivacySecurity':
                            navigation.navigate(result.route);
                            break;
                          default:
                            navigation.navigate(result.route, {setting: result.target ?? (result.label === result.page || result.page === 'AAK Stream' ? undefined : result.label)});
                        }
                      }}
                    />
                  ))}
                </SettingsSection>
              ) : (
                <AppText role="bodyMedium" style={{color: colors.onSurfaceVariant}}>
                  No matching settings
                </AppText>
              )
            ) : searchFocused && searchHistory.length > 0 ? (
              <>
                <SettingsSection title="Recent searches">
                  {searchHistory.map((query, index) => (
                    <SettingsRow
                      key={query}
                      title={query}
                      icon="history"
                      divider={index < searchHistory.length - 1}
                      onPress={() => {
                        setSearchQuery(query);
                        Keyboard.dismiss();
                      }}
                    />
                  ))}
                </SettingsSection>
                <View style={{alignItems: 'center'}}>
                  <Button
                    variant="text"
                    onPress={() => {
                      settingsStorage.setSettingsSearchHistory([]);
                      setSearchHistory([]);
                      if (isTV) searchInputRef.current?.focus();
                    }}>
                    Clear search history
                  </Button>
                </View>
              </>
            ) : (
              <>
                <SettingsSection title="Content sources">
                  <SettingsRow
                    ref={providerManagerRowRef}
                    hasTVPreferredFocus={isTV && installedProviders.length === 0}
                    title="Provider Manager & Content Sources"
                    description={`Active: ${provider?.display_name || 'None'} · Install, update & configure (${installedProviders.length} installed)`}
                    icon="puzzle-outline"
                    divider={!zendaSourceConnected}
                    onPress={() => navigation.navigate('Extensions')}
                  />
                  {!zendaSourceConnected ? (
                    <SettingsRow
                      title="Connect Built-in Zenda-Cross Source"
                      description="Add the official built-in catalog source"
                      icon="lightning-bolt-outline"
                      divider={false}
                      onPress={handleConnectZendaCross}
                    />
                  ) : null}
                </SettingsSection>

                <SettingsSection title="Account & Membership">
                  <SettingsRow
                    title={
                      accountProfile.authMode === 'guest'
                        ? 'Account & Profile (Guest Mode)'
                        : `${accountProfile.displayName} (@${accountProfile.username})`
                    }
                    description={
                      accountProfile.authMode === 'guest'
                        ? 'Create an Offline Account with Account ID, or sign in'
                        : `${accountProfile.accountId ?? 'Offline'} · Profile & sign out`
                    }
                    icon="account-circle-outline"
                    onPress={() =>
                      navigation.navigate(
                        accountProfile.authMode === 'guest'
                          ? 'AccountAuth'
                          : 'AccountProfile',
                      )
                    }
                  />
                  <SettingsRow
                    title="AAK Premium"
                    description={
                      membership.isEntitled
                        ? 'Active membership & billing'
                        : 'Plans, benefits & upcoming membership features'
                    }
                    icon="crown-outline"
                    onPress={() => navigation.navigate('AAKPremium')}
                  />
                  <SettingsRow
                    title="My Devices"
                    description={
                      deviceActivated
                        ? `Offline activated (${shortDeviceId || 'Device'})`
                        : 'Hardware activation status & device list'
                    }
                    icon="cellphone-link"
                    onPress={() => navigation.navigate('MyDevices')}
                  />
                  <SettingsRow
                    title="Privacy & Security"
                    description="Device Keystore seal & guest data boundaries"
                    icon="shield-lock-outline"
                    divider={false}
                    onPress={() => navigation.navigate('PrivacySecurity')}
                  />
                </SettingsSection>

                <SettingsSection title="Network">
                  <DnsPreference />
                </SettingsSection>

                <SettingsSection title="Options">
                  <SettingsRow
                    title="Appearance"
                    // description="Accent colors and launcher icon"
                    icon="palette-outline"
                    onPress={() => navigation.navigate('Appearance')}
                  />
                  <SettingsRow
                    title="Player settings"
                    icon="play-circle-outline"
                    onPress={() => navigation.navigate('PlayerSettings')}
                  />
                  {hideDownloadsTab && (
                    <SettingsRow
                      title="Downloads"
                      icon="download-circle-outline"
                      onPress={() => navigation.navigate('DownloadsStack')}
                    />
                  )}
                  <SettingsRow
                    title="Preferences"
                    icon="tune-variant"
                    divider={false}
                    onPress={() => navigation.navigate('Preferences')}
                  />
                </SettingsSection>

                <SettingsSection title="Data Management">
                  <SettingsRow
                    title="Data management"
                    description="Backups, cache, watch progress, and sync"
                    icon="database-outline"
                    divider={false}
                    onPress={() => navigation.navigate('DataManagement')}
                  />
                </SettingsSection>

                <SettingsSection title="AAK Stream">
                  <SettingsRow
                    title={isPlayStore ? 'About AAK Stream' : 'About & updates'}
                    icon="information-outline"
                    onPress={() => navigation.navigate('About')}
                  />
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: 14,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                    }}>
                    <AakBrandMark size="sm" showWordmark={false} />
                    <View style={{flex: 1}}>
                      <AppText
                        role="bodyLargeEmphasized"
                        style={{color: colors.onSurface}}>
                        AAK Stream
                      </AppText>
                      <AppText
                        role="bodySmall"
                        style={{color: colors.onSurfaceVariant, marginTop: 2}}>
                        AAK Liquid Glass · Providers & Local Player
                      </AppText>
                    </View>
                  </View>
                </SettingsSection>
              </>
            )}
          </View>
        </ScrollView>
        <BackToTopButton
          visible={showBackToTop}
          bottomInset={floatingTabBarInset}
          onPress={() => {
            scrollRef.current?.scrollTo({y: 0, animated: true});
            handleBackToTopScroll(0);
          }}
        />
      </TVFocusGuide>
    </ScreenSafeArea>
  );
};

export default Settings;
