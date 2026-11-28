import ScreenSafeArea from '../../components/ui/ScreenSafeArea';
import ProviderAdultBadge from '../../components/ProviderAdultBadge';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {
  View,
  Image,
  ScrollView,
  findNodeHandle,
  Keyboard,
  TextInput,
  BackHandler,
} from 'react-native';

interface ProviderItemProps {
  item: ProviderExtension;
  isSelected: boolean;
  isFirst: boolean;
  isLast: boolean;
  colors: any;
  onSelect: (item: ProviderExtension) => void;
}

import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';

function ProviderItemContent({
  item,
  isSelected,
  colors,
}: {
  item: ProviderExtension;
  isSelected: boolean;
  colors: any;
}) {
  const {glass} = getThemeFromColors(colors);
  return (
    <View className="flex-col items-center justify-center h-full p-3">
      <View
        style={{
          alignItems: 'center',
          backgroundColor: colors.surfaceContainerLow,
          borderColor: glass.border,
          borderRadius: 10,
          borderWidth: 1,
          height: 32,
          justifyContent: 'center',
          overflow: 'hidden',
          width: 32,
        }}>
        {item.icon ? (
          <Image
            source={{uri: item.icon}}
            style={{height: 32, width: 32}}
            resizeMode="cover"
          />
        ) : (
          <MaterialIcons
            name="extension"
            size={18}
            color={isSelected ? colors.primary : colors.onSurfaceVariant}
          />
        )}
      </View>
      {item.adult === true && (
        <View style={{position: 'absolute', left: 4, top: 6}}>
          <ProviderAdultBadge />
        </View>
      )}
      <AppText
        numberOfLines={1}
        role="labelMediumEmphasized"
        style={{
          color: colors.onSurface,
          marginTop: 8,
          textAlign: 'center',
        }}>
        {item.display_name}
      </AppText>
      {isSelected && (
        <View style={{position: 'absolute', right: 8, top: 8}}>
          <MaterialIcons
            name="check-circle"
            size={18}
            color={colors.primary}
          />
        </View>
      )}
    </View>
  );
}

const TVProviderItem = ({
  item,
  isSelected,
  isFirst,
  isLast,
  colors,
  onSelect,
}: ProviderItemProps) => {
  const itemRef = React.useRef<View>(null);
  const [handle, setHandle] = React.useState<number | null>(null);
  const screenFocused = useIsFocused();

  return (
    <View
      style={{
        height: 84,
        marginRight: 12,
        width: 132,
      }}>
      <TVFocusable
        ref={itemRef}
        onLayout={() => {
          if (itemRef.current) {
            const h = findNodeHandle(itemRef.current);
            setHandle(h);
            if (screenFocused && isFirst && h) {
              useTVNavigationStore.getState().setActiveScreenFocusHandle(h);
            }
          }
        }}
        onFocus={() => {
          if (itemRef.current) {
            const h = findNodeHandle(itemRef.current);
            if (screenFocused && h) {
              useTVNavigationStore.getState().setActiveScreenFocusHandle(h);
            }
          }
        }}
        hasTVPreferredFocus={isFirst}
        nextFocusRight={isLast ? handle : undefined}
        onPress={() => onSelect(item)}
        borderRadius={20}
        focusScale={1.08}
        style={{
          flex: 1,
          backgroundColor: isSelected ? colors.surfaceContainerHighest : colors.surfaceContainerLow,
          borderColor: isSelected ? colors.primary : colors.outlineVariant,
          borderRadius: 20,
          borderWidth: isSelected ? 2 : 1,
        }}>
        <ProviderItemContent
          item={item}
          isSelected={isSelected}
          colors={colors}
        />
      </TVFocusable>
    </View>
  );
};

const MobileProviderItem = ({
  item,
  isSelected,
  colors,
  onSelect,
}: ProviderItemProps) => (
  <View
    style={{
      height: 84,
      marginRight: 12,
      width: 132,
    }}>
    <TVFocusable
      onPress={() => onSelect(item)}
      borderRadius={20}
      style={{
        flex: 1,
        backgroundColor: isSelected ? colors.surfaceContainerHighest : colors.surfaceContainerLow,
        borderColor: isSelected ? colors.primary : colors.outlineVariant,
        borderRadius: 20,
        borderWidth: isSelected ? 2 : 1,
      }}>
      <ProviderItemContent
        item={item}
        isSelected={isSelected}
        colors={colors}
      />
    </TVFocusable>
  </View>
);

const ProviderItem = React.memo(isTV ? TVProviderItem : MobileProviderItem);
import React, {useCallback, useMemo} from 'react';
import {
  settingsStorage,
  ProviderExtension,
  extensionStorage,
} from '../../lib/storage';
import {extensionManager} from '../../lib/services/ExtensionManager';
import {getThemeFromColors} from '../../theme/tokens';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import useContentStore from '../../lib/zustand/contentStore';
import {
  NativeStackScreenProps,
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import {SettingsStackParamList, TabStackParamList} from '../../App';
import {MaterialIcons, MaterialCommunityIcons} from '@expo/vector-icons';
import {
  useFocusEffect,
  useIsFocused,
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
import Constants from 'expo-constants';
import {searchSettings} from './settingsSearch';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {useActivationStore} from '../../lib/activation/deviceActivation';
type Props = NativeStackScreenProps<SettingsStackParamList, 'Settings'>;

const Settings = ({navigation}: Props) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [belowFoldReady, setBelowFoldReady] = React.useState(isTV);
  const [sourcesTick, setSourcesTick] = React.useState(0);
  const [searchHistory, setSearchHistory] = React.useState(
    () => settingsStorage.getSettingsSearchHistory(),
  );
  React.useEffect(() => {
    if (isTV) return;
    return scheduleWhenIdle(() => setBelowFoldReady(true), 0, true);
  }, []);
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
  const {glass} = getThemeFromColors(colors);
  const floatingTabBarInset = useFloatingTabBarInset();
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
  const setProvider = useContentStore(state => state.setProvider);
  const installedProviders = useVisibleInstalledProviders();
  const hideDownloadsTab = useNavigationPreferencesStore(
    state => state.hideDownloadsTab,
  );
  const accountProfile = useAccountStore(state => state.profile);
  const membership = useAccountStore(state => state.membership);
  const deviceActivated = useActivationStore(state => state.activated);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);

  const handleProviderSelect = useCallback(
    (item: ProviderExtension) => {
      setProvider(item);
      // Add haptic feedback
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('virtualKey', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      // Navigate to home screen
      tabNavigation.navigate('HomeStack');
    },
    [setProvider, tabNavigation],
  );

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

  const providersList = useMemo(
    () =>
      installedProviders.map((item, index) => (
        <ProviderItem
          key={item.value}
          item={item}
          isSelected={provider.value === item.value}
          isFirst={index === 0}
          isLast={index === installedProviders.length - 1}
          colors={colors}
          onSelect={handleProviderSelect}
        />
      )),
    [installedProviders, provider.value, colors, handleProviderSelect],
  );

  return (
    <ScreenSafeArea className="bg-transparent">
      <TVFocusGuide
        autoFocus={true}
        trapFocusRight={true}
        trapFocusDown={true}
        style={{flex: 1}}>
        <ScrollView
          focusable={false}
          accessible={false}
          className="h-full w-full bg-transparent"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          bounces={true}
          overScrollMode="always"
          contentContainerStyle={{
            paddingTop: 15,
            paddingBottom: 24 + floatingTabBarInset,
            flexGrow: 1,
          }}>
          <View className="p-5">
            <AppText
              role="headlineLargeEmphasized"
              className="mb-6 text-m3-on-background">
              Settings
            </AppText>

            <View
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHighest,
                borderColor: colors.outlineVariant,
                borderRadius: 24,
                borderWidth: 1,
                flexDirection: 'row',
                marginBottom: 20,
                minHeight: 52,
                paddingHorizontal: 14,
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
                <View className="mb-6">
                  <View className="flex-row items-center justify-between mb-3 px-0.5">
                    <AppText
                      role="labelLarge"
                      style={{color: colors.onSurfaceVariant}}>
                      Content Provider
                    </AppText>
                    <View
                      style={{
                        backgroundColor: colors.surfaceContainerHigh,
                        borderColor: glass.border,
                        borderRadius: 999,
                        borderWidth: 1,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}>
                      <AppText
                        role="labelSmall"
                        style={{color: colors.primary, fontWeight: '600'}}>
                        {provider?.display_name || 'None active'}
                      </AppText>
                    </View>
                  </View>
                  <View
                    style={{
                      backgroundColor: colors.surfaceContainerLow,
                      borderColor: glass.border,
                      borderRadius: 24,
                      borderWidth: 1,
                      paddingVertical: 14,
                    }}>
                    <ScrollView
                      horizontal
                      nestedScrollEnabled
                      focusable={false}
                      accessible={false}
                      showsHorizontalScrollIndicator={false}
                      style={{flexGrow: 0}}
                      contentContainerStyle={{
                        alignItems: 'center',
                        paddingHorizontal: 12,
                      }}>
                      <View style={{flexDirection: 'row', alignItems: 'center'}}>
                        {providersList}
                      </View>
                      {installedProviders.length === 0 && (
                        <AppText
                          role="bodyMedium"
                          style={{
                            color: colors.onSurfaceVariant,
                            paddingHorizontal: 8,
                            paddingVertical: 18,
                          }}>
                          No providers installed yet
                        </AppText>
                      )}
                    </ScrollView>
                    <View
                      style={{
                        borderTopColor: glass.border,
                        borderTopWidth: 1,
                        marginHorizontal: 14,
                        marginTop: 12,
                        paddingTop: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}>
                      <View style={{flex: 1}}>
                        <AppText
                          role="labelMediumEmphasized"
                          style={{color: colors.onSurface}}>
                          Built-in Zenda-Cross Source
                        </AppText>
                        <AppText
                          role="bodySmall"
                          style={{color: colors.onSurfaceVariant, marginTop: 1}}>
                          {zendaSourceConnected
                            ? 'Integrated official catalog connected'
                            : 'Connect official catalog without typing URLs'}
                        </AppText>
                      </View>
                      <TVFocusable
                        onPress={handleConnectZendaCross}
                        borderRadius={999}
                        focusScale={1.04}
                        accessibilityRole="button"
                        accessibilityLabel={
                          zendaSourceConnected
                            ? 'Open Zenda-Cross providers'
                            : 'Connect built-in Zenda-Cross source'
                        }
                        style={{
                          alignItems: 'center',
                          backgroundColor: zendaSourceConnected
                            ? colors.surfaceContainerHighest
                            : colors.primaryContainer,
                          borderColor: zendaSourceConnected
                            ? glass.border
                            : colors.primary,
                          borderRadius: 999,
                          borderWidth: 1,
                          flexDirection: 'row',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                        }}>
                        <MaterialCommunityIcons
                          name={zendaSourceConnected ? 'check-decagram' : 'lightning-bolt'}
                          size={15}
                          color={
                            zendaSourceConnected
                              ? colors.primary
                              : colors.onPrimaryContainer
                          }
                        />
                        <AppText
                          role="labelMediumEmphasized"
                          style={{
                            color: zendaSourceConnected
                              ? colors.onSurface
                              : colors.onPrimaryContainer,
                          }}>
                          {zendaSourceConnected ? 'Browse' : 'Connect'}
                        </AppText>
                      </TVFocusable>
                    </View>
                  </View>
                </View>
                <SettingsSection title="Provider tools">
                  <SettingsRow
                    ref={providerManagerRowRef}
                    hasTVPreferredFocus={isTV && installedProviders.length === 0}
                    title="Provider Manager & Content Sources"
                    description="Install, update, test & switch provider extensions"
                    icon="puzzle-outline"
                    divider={false}
                    onPress={() => navigation.navigate('Extensions')}
                  />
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
                        ? 'Sign in, create account, or preview profile UI'
                        : 'Profile dashboard, manage account & sign out'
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

                {belowFoldReady ? (
                  <>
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
                            AAK Stream Studio
                          </AppText>
                          <AppText
                            role="bodySmall"
                            style={{color: colors.onSurfaceVariant, marginTop: 2}}>
                            Matte Light & Obsidian Cinema · Providers & Local Player
                          </AppText>
                        </View>
                      </View>
                    </SettingsSection>
                  </>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>
      </TVFocusGuide>
    </ScreenSafeArea>
  );
};

export default Settings;
