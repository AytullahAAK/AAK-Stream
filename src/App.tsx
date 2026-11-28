import {getPlayerOrientation} from './lib/player/playerOrientation';
import type {SettingsSearchParams} from './components/ui/SettingsSearchTarget';
import {
  navigationWorkListeners,
  beginUIInteraction,
  endUIInteraction,
  flushInteractionCommits,
  scheduleWhenIdle,
} from './lib/performance/idleWork';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import './global.css';
import Home from './screens/home/Home';
import Info from './screens/home/Info';
import ContinueWatchingScreen from './screens/home/ContinueWatchingScreen';
import Player from './screens/home/Player';
import {getInitialVideoIntent, subscribeVideoIntent, setVideoIntentsEnabled, supportsVideoIntents, videoIntentPlayerParams, type VideoIntentPayload} from './lib/services/videoIntent';
import Settings from './screens/settings/Settings';
import Library from './screens/Library';
import LocalContent from './screens/LocalContent';
import Search from './screens/Search';
import {isTV} from './lib/tv';
import ScrollList from './screens/ScrollList';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {BlurTargetView} from 'expo-blur';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import 'react-native-reanimated';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import WebView from './screens/WebView';
import SearchResults from './screens/SearchResults';
// import DisableProviders from './screens/settings/DisableProviders';
import About, {checkForUpdate} from './screens/settings/About';
import {hideBootSplash, SPLASH_FALLBACK_HIDE_MS} from './lib/utils/bootSplash';
import {SystemBars} from 'react-native-edge-to-edge';
import {enableFreeze, enableScreens} from 'react-native-screens';
import Preferences from './screens/settings/Preference';
import PlayerSettings from './screens/settings/PlayerSettings';
import PlayerControlSettings from './screens/settings/PlayerControlSettings';
import Appearance from './screens/settings/Appearance';
import DataManagement from './screens/settings/DataManagement';
import FollowedShows from './screens/settings/FollowedShows';
import DeviceActivationScreen from './screens/activation/DeviceActivationScreen';
import AccountAuthScreen from './screens/account/AccountAuthScreen';
import AccountProfileScreen from './screens/account/AccountProfileScreen';
import AccountManageScreen from './screens/account/AccountManageScreen';
import AAKPremiumScreen from './screens/account/AAKPremiumScreen';
import MyDevicesScreen from './screens/account/MyDevicesScreen';
import PrivacySecurityScreen from './screens/account/PrivacySecurityScreen';
import {useActivationStore} from './lib/activation/deviceActivation';
import {M3ThemeProvider} from './theme/M3ThemeProvider';
import {useAAKTheme, useM3Colors} from './theme/M3PaletteContext';
import {AppState, Linking, LogBox, Platform, useWindowDimensions, View} from 'react-native';
import {vegaCastService} from './lib/remote/vegaCastService';
import {EpisodeLink, Stream} from './lib/providers/types';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Downloads from './screens/downloads/Downloads';
import DownloadedDetails from './screens/downloads/DownloadedDetails';
import SubtitlePreference from './screens/settings/SubtitleSettings';
import Extensions from './screens/settings/Extensions';
import Constants from 'expo-constants';
import {settingsStorage, migrateWatchProgressFromCacheStorage} from './lib/storage';
import {syncParallelStreaming} from './lib/parallelStreaming';
import {updateProvidersService} from './lib/services/UpdateProviders';
import {cleanupStaleUpdateApks} from './lib/services/apkVerification';
import {
  checkForAppUpdate,
  promptAvailableUpdateDialog,
} from './lib/services/appUpdateService';
import {checkStartupNotice} from './lib/services/startupNotice';
import {
  checkFollowedShowsIfDue,
  syncEpisodeCheckSchedule,
} from './lib/services/episodeCheckService';
import {QueryClientProvider} from '@tanstack/react-query';
import {queryClient} from './lib/client';
import GlobalErrorBoundary from './components/GlobalErrorBoundary';
import notifee, {EventType} from '@notifee/react-native';
import notificationService from './lib/services/Notification';
import WafWebViewDialog from './components/WafWebViewDialog';
import VerificationConsentDialog from './components/VerificationConsentDialog';
import ProviderSandboxHost from './components/ProviderSandboxHost';
import AmbientBackdrop from './components/AmbientBackdrop';
import {syncDohSettings} from './lib/services/dohService';
import {syncWarpSettings} from './lib/services/warpService';
import {syncByeDpiSettings} from './lib/services/byeDpiService';
import {
  getInitialSourceIntent,
  setPendingSourceToken,
  subscribeSourceIntent,
  type SourceIntentPayload,
} from './lib/services/sourceIntent';
import {
  reconcileCompletedDownloadOutputs,
  reconcileDownloadState,
} from './lib/downloadReconciliation';
import useDownloadsStore from './lib/zustand/downloadsStore';
import useNavigationPreferencesStore from './lib/zustand/navigationPreferencesStore';
import {syncTabVisibility, useTabVisibilityStore} from './lib/zustand/tabVisibilityStore';
import {
  initializeSyncService,
  publishSyncManifest,
  syncFromSharedFolder,
} from './lib/sync/syncService';
import StreamingTabBar from './components/navigation/StreamingTabBar';
import {
  createTabBarOverlayStore,
  TabBarOverlayOutlet,
  TabBarOverlayPublisher,
} from './components/navigation/TabBarOverlayHost';
import {
  FloatingTabBarInsetContext,
  getGlassTabBarClearance,
  isTabRouteOnSubpage,
} from './components/navigation/FloatingTabBarInsetContext';
import AppDialogHost from './components/AppDialogHost';
import TitlePreviewHost from './components/TitlePreviewHost';
import {RemoteVolumeToast} from './components/remote-player/RemoteVolumeToast';
import useTitlePreviewStore from './lib/zustand/titlePreviewStore';
import {
  getAnalytics,
  getCrashlytics,
  isFirebaseNativeReady,
} from './lib/utils/firebaseSafe';

enableScreens(true);
enableFreeze(true);

export type HomeStackParamList = {
  Home: undefined;
  Info: {link: string; provider?: string; poster?: string};
  ContinueWatching: {localOnly?: boolean} | undefined;
  ScrollList: {
    filter: string;
    title?: string;
    providerValue?: string;
    isSearch: boolean;
  };
  Webview: {link: string};
};

export type RootStackParamList = {
  TabStack:
    | {
        screen?: keyof TabStackParamList;
        params?: {
          screen?: string;
          // Nested screen params, or a leaf screen's own params.
          params?: Record<string, unknown>;
        };
      }
    | undefined;
  Player: {
    linkIndex: number;
    episodeList: EpisodeLink[];
    directUrl?: string;
    localContent?: boolean;
    externalVideo?: {mimeType: string};
    type: string;
    primaryTitle?: string;
    secondaryTitle?: string;
    poster: {
      logo?: string;
      poster?: string;
      background?: string;
    };
    file?: string;
    providerValue?: string;
    infoUrl?: string;
    alwaysCast?: boolean;
    // Plays first, before online servers load (an unfinished download).
    initialStream?: Stream;
  };
};

export type SearchStackParamList = {
  Search: undefined;
  ScrollList: {
    filter: string;
    title?: string;
    providerValue?: string;
    isSearch: boolean;
  };
  Info: {link: string; provider?: string; poster?: string};
  SearchResults: {filter: string; availableProviders?: string[]};
};

export type WatchListStackParamList = {
  LocalContent: {editId?: string; collectionId?: string} | undefined;
  WatchList: undefined;
  Info: {link: string; provider?: string; poster?: string};
};

export type SettingsStackParamList = {
  Settings: undefined;
  Appearance: SettingsSearchParams;
  DisableProviders: undefined;
  About: SettingsSearchParams;
  Preferences: SettingsSearchParams;
  PlayerSettings: SettingsSearchParams;
  PlayerControlSettings: undefined;
  SubTitlesPreferences: SettingsSearchParams;
  Extensions: {addSource?: string; requestId?: number} | undefined;
  DownloadsStack: undefined;
  DataManagement: SettingsSearchParams;
  FollowedShows: SettingsSearchParams;
  Info: {link: string; provider?: string; poster?: string};
  AccountAuth: {initialTab?: 'signin' | 'signup' | 'forgot'} | undefined;
  AccountProfile: undefined;
  AccountManage: undefined;
  AAKPremium: undefined;
  MyDevices: undefined;
  PrivacySecurity: undefined;
};

export type DownloadsStackParamList = {
  Downloads: undefined;
  DownloadedDetails: {groupId: string; localTitleId?: never} | {localTitleId: string; groupId?: never};
  Info: {link: string; provider?: string; poster?: string};
};

export type TabStackParamList = {
  HomeStack: undefined;
  SearchStack: undefined;
  WatchListStack: undefined;
  DownloadsStack: undefined;
  SettingsStack: undefined;
};
const Tab = createBottomTabNavigator<TabStackParamList>();
// Navigators and their screen components live at module scope. Created inside
// App, every App render made new component types and remounted all tabs.
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();
const SearchStack = createNativeStackNavigator<SearchStackParamList>();
const WatchListStack = createNativeStackNavigator<WatchListStackParamList>();
const DownloadsStack = createNativeStackNavigator<DownloadsStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();
let pendingVideo: VideoIntentPayload | undefined;
const openVideoIntent = (payload: VideoIntentPayload): void => {
  if (!settingsStorage.isOpenVideosFromOtherAppsEnabled()) return;
  if (!useActivationStore.getState().activated || !navigationRef.isReady()) {
    pendingVideo = payload;
    return;
  }
  pendingVideo = undefined;
  // Replace an already-open player so its episode and stream state is reset.
  navigationRef.dispatch({
    type: navigationRef.getCurrentRoute()?.name === 'Player' ? 'REPLACE' : 'PUSH',
    payload: {name: 'Player', params: videoIntentPlayerParams(payload)},
  });
};
let pendingDownloadsNavigation = false;
let pendingInfoNavigation:
  | {link: string; provider?: string; poster?: string}
  | undefined;
let pendingAddSource: SourceIntentPayload | undefined;

LogBox.ignoreLogs([
  'You have passed a style to FlashList',
  'new NativeEventEmitter()',
  'Failed to fetch manifest',
]);

export const openDownloadsScreen = (): void => {
  if (!useActivationStore.getState().activated || !navigationRef.isReady()) {
    pendingDownloadsNavigation = true;
    return;
  }
  pendingDownloadsNavigation = false;
  if (settingsStorage.hideDownloadsTab()) {
    navigationRef.navigate('TabStack', {
      screen: 'SettingsStack',
      params: {screen: 'DownloadsStack'},
    });
    return;
  }
  navigationRef.navigate('TabStack', {screen: 'DownloadsStack'});
};

export const openInfoScreen = (params: {
  link: string;
  provider?: string;
  poster?: string;
}): void => {
  if (!useActivationStore.getState().activated || !navigationRef.isReady()) {
    pendingInfoNavigation = params;
    return;
  }
  pendingInfoNavigation = undefined;
  navigationRef.navigate('TabStack', {
    screen: 'HomeStack',
    params: {
      screen: 'Info',
      params,
    },
  });
};

// Opens Extensions with the add source dialog prefilled. The user still
// confirms there, so another app or web page cannot add a source silently.
const openAddSourceScreen = (payload: SourceIntentPayload): void => {
  if (!useActivationStore.getState().activated || !navigationRef.isReady()) {
    pendingAddSource = payload;
    return;
  }
  pendingAddSource = undefined;
  const requestId = Date.now();
  setPendingSourceToken(requestId, payload.token);
  navigationRef.navigate('TabStack', {
    screen: 'SettingsStack',
    params: {
      screen: 'Extensions',
      params: {addSource: payload.url, requestId},
    },
  });
};

const stackScreenOptions = {
  headerShown: false,
  animation: 'ios_from_right',
  animationDuration: 200,
  freezeOnBlur: true,
} as const;

const rootStackScreenOptions = {
  ...stackScreenOptions,
  contentStyle: {backgroundColor: 'transparent'},
} as const;

const navigationFonts = {
  regular: {
    fontFamily: 'Inter_400Regular',
    fontWeight: '400',
  },
  medium: {
    fontFamily: 'Inter_500Medium',
    fontWeight: '500',
  },
  bold: {
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  heavy: {
    fontFamily: 'Inter_800ExtraBold',
    fontWeight: '800',
  },
} as const;

const playerScreenOptions = ({route}: {route: {params?: object}}) => {
  const isRemotePortrait =
    !isTV &&
    (Boolean((route.params as any)?.alwaysCast) ||
      settingsStorage.isAlwaysCastMode());
  const autoRotate = !isTV && settingsStorage.isPlayerAutoRotateEnabled();
  return {
    orientation: getPlayerOrientation({
      isTV,
      remote: isRemotePortrait,
      autoRotate,
      manual: autoRotate ? null : settingsStorage.getPlayerManualOrientation(),
    }),
    statusBarHidden: isTV || !isRemotePortrait,
    navigationBarHidden: isTV || !isRemotePortrait,
    autoHideHomeIndicator: isTV || !isRemotePortrait,
  };
};

const logScreenView = async () => {
  try {
    const route = navigationRef.getCurrentRoute();
    if (route?.name) {
      const analytics = getAnalytics();
      analytics &&
        (await analytics().logScreenView({
          screen_name: route.name,
          screen_class: 'Navigation',
        }));
    }
  } catch {}
};

type TabIconProps = {focused: boolean; color: string; size: number};
type TabIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const makeTabIcon =
  (focusedName: TabIconName, unfocusedName: TabIconName) =>
  ({focused, color, size}: TabIconProps) => (
    <MaterialCommunityIcons
      name={focused ? focusedName : unfocusedName}
      color={color}
      size={size}
    />
  );

const homeTabOptions = {
  title: 'Home',
  tabBarIcon: makeTabIcon('home-variant', 'home-variant-outline'),
};
const searchTabOptions = {
  title: 'Search',
  tabBarIcon: makeTabIcon('magnify', 'magnify'),
};
const watchListTabOptions = {
  title: 'Library',
  tabBarIcon: makeTabIcon('bookmark', 'bookmark-outline'),
};
const downloadsTabOptions = {
  title: 'Downloads',
  tabBarIcon: makeTabIcon('download', 'download-outline'),
};
const settingsTabOptions = {
  title: 'Settings',
  tabBarIcon: makeTabIcon('cog', 'cog-outline'),
};

function TabScreenInsetProvider({
  children,
  route,
  navigation,
  floatingTabBarInset,
  hideGlassTabBarInSubpages,
}: {
  children: React.ReactNode;
  route: TabScreenLayoutProps['route'];
  navigation: TabScreenLayoutProps['navigation'];
  floatingTabBarInset: number;
  hideGlassTabBarInSubpages: boolean;
}) {
  const onSubpage = useTabVisibilityStore(state => state.subpages[route.key]);
  const routeWithState = navigation
    .getState()
    ?.routes.find(item => item.key === route.key);
  const hiddenOnSubpage =
    hideGlassTabBarInSubpages &&
    (onSubpage ?? isTabRouteOnSubpage(routeWithState ?? route));
  const tabInset = hiddenOnSubpage ? 0 : floatingTabBarInset;

  return (
    <FloatingTabBarInsetContext.Provider value={tabInset}>
      {children}
    </FloatingTabBarInsetContext.Provider>
  );
}

const ROOT_TAB_ROUTES = new Set([
  'Home',
  'Search',
  'WatchList',
  'Downloads',
  'Settings',
]);

function StackScreenAmbientLayout({
  children,
  routeName,
}: {
  children: React.ReactNode;
  routeName: string;
}) {
  const colors = useM3Colors();
  if (ROOT_TAB_ROUTES.has(routeName)) {
    return <>{children}</>;
  }
  return (
    <View style={{flex: 1, backgroundColor: colors.background}}>
      <AmbientBackdrop />
      {children}
    </View>
  );
}

function HomeStackScreen() {
  const renderLayout = useCallback(
    ({children, route}: {children: React.ReactNode; route: {name: string}}) => (
      <StackScreenAmbientLayout routeName={route.name}>
        {children}
      </StackScreenAmbientLayout>
    ),
    [],
  );
  return (
    <HomeStack.Navigator
      screenListeners={navigationWorkListeners}
      screenLayout={renderLayout}
      screenOptions={stackScreenOptions}>
      <HomeStack.Screen name="Home" component={Home} />
      <HomeStack.Screen name="Info" component={Info} />
      <HomeStack.Screen name="ContinueWatching" component={ContinueWatchingScreen} />
      <HomeStack.Screen name="ScrollList" component={ScrollList} />
      <HomeStack.Screen name="Webview" component={WebView} />
    </HomeStack.Navigator>
  );
}

function SearchStackScreen() {
  const renderLayout = useCallback(
    ({children, route}: {children: React.ReactNode; route: {name: string}}) => (
      <StackScreenAmbientLayout routeName={route.name}>
        {children}
      </StackScreenAmbientLayout>
    ),
    [],
  );
  return (
    <SearchStack.Navigator
      screenListeners={navigationWorkListeners}
      screenLayout={renderLayout}
      screenOptions={stackScreenOptions}>
      <SearchStack.Screen name="Search" component={Search} />
      <SearchStack.Screen name="ScrollList" component={ScrollList} />
      <SearchStack.Screen name="Info" component={Info} />
      <SearchStack.Screen name="SearchResults" component={SearchResults} />
      <HomeStack.Screen name="Webview" component={WebView} />
    </SearchStack.Navigator>
  );
}

function WatchListStackScreen() {
  const renderLayout = useCallback(
    ({children, route}: {children: React.ReactNode; route: {name: string}}) => (
      <StackScreenAmbientLayout routeName={route.name}>
        {children}
      </StackScreenAmbientLayout>
    ),
    [],
  );
  return (
    <WatchListStack.Navigator
      screenListeners={navigationWorkListeners}
      screenLayout={renderLayout}
      screenOptions={stackScreenOptions}>
      <WatchListStack.Screen name="WatchList" component={Library} />
      <WatchListStack.Screen name="LocalContent" component={LocalContent} />
      <WatchListStack.Screen name="Info" component={Info} />
    </WatchListStack.Navigator>
  );
}

function DownloadsStackScreen() {
  const renderLayout = useCallback(
    ({children, route}: {children: React.ReactNode; route: {name: string}}) => (
      <StackScreenAmbientLayout routeName={route.name}>
        {children}
      </StackScreenAmbientLayout>
    ),
    [],
  );
  return (
    <DownloadsStack.Navigator
      screenListeners={navigationWorkListeners}
      screenLayout={renderLayout}
      screenOptions={stackScreenOptions}>
      <DownloadsStack.Screen name="Downloads" component={Downloads} />
      <DownloadsStack.Screen
        name="DownloadedDetails"
        component={DownloadedDetails}
      />
      <DownloadsStack.Screen name="Info" component={Info} />
    </DownloadsStack.Navigator>
  );
}

function SettingsStackScreen() {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const renderLayout = useCallback(
    ({children, route}: {children: React.ReactNode; route: {name: string}}) => {
      if (ROOT_TAB_ROUTES.has(route.name)) {
        return <>{children}</>;
      }
      const needsTopPadding = route.name !== 'DownloadsStack' && route.name !== 'Info';
      return (
        <View style={{flex: 1, backgroundColor: colors.background}}>
          <AmbientBackdrop />
          <View style={{flex: 1, paddingTop: needsTopPadding && !isTV ? insets.top : 0}}>
            {children}
          </View>
        </View>
      );
    },
    [colors.background, insets.top],
  );

  return (
    <SettingsStack.Navigator
      screenListeners={navigationWorkListeners}
      screenLayout={renderLayout}
      screenOptions={stackScreenOptions}>
      <SettingsStack.Screen name="Settings" component={Settings} />
      <SettingsStack.Screen
        name="Appearance"
        component={Appearance}
      />
      {/* <SettingsStack.Screen
        name="DisableProviders"
        component={DisableProviders}
      /> */}
      <SettingsStack.Screen
        name="About"
        component={About}
      />
      <SettingsStack.Screen name="PlayerSettings" component={PlayerSettings} />
      <SettingsStack.Screen name="PlayerControlSettings" component={PlayerControlSettings} />
      <SettingsStack.Screen name="DataManagement" component={DataManagement} />
      <SettingsStack.Screen
        name="FollowedShows"
        component={FollowedShows}
      />
      <SettingsStack.Screen
        name="Info"
        component={Info}
      />
      <SettingsStack.Screen
        name="Preferences"
        component={Preferences}
      />
      <SettingsStack.Screen
        name="Extensions"
        component={Extensions}
      />
      <SettingsStack.Screen
        name="DownloadsStack"
        component={DownloadsStackScreen}
      />
      <SettingsStack.Screen
        name="SubTitlesPreferences"
        component={SubtitlePreference}
      />
      <SettingsStack.Screen
        name="AccountAuth"
        component={AccountAuthScreen}
      />
      <SettingsStack.Screen
        name="AccountProfile"
        component={AccountProfileScreen}
      />
      <SettingsStack.Screen
        name="AccountManage"
        component={AccountManageScreen}
      />
      <SettingsStack.Screen
        name="AAKPremium"
        component={AAKPremiumScreen}
      />
      <SettingsStack.Screen
        name="MyDevices"
        component={MyDevicesScreen}
      />
      <SettingsStack.Screen
        name="PrivacySecurity"
        component={PrivacySecurityScreen}
      />
    </SettingsStack.Navigator>
  );
}

type TabScreenLayoutProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tab.Navigator>['screenLayout']>
>[0];

function TabStack() {
  // Native tab retention can leave inactive Screen roots above Home on Android.
  // Use the navigator's native detach policy until retention is touch-safe.
  const insets = useSafeAreaInsets();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const isLargeScreen = isTV || Math.min(windowWidth, windowHeight) >= 600;
  const hideDownloadsTab = useNavigationPreferencesStore(
    state => state.hideDownloadsTab,
  );
  const glassTabBar = useNavigationPreferencesStore(state => state.glassTabBar);
  const hideGlassTabBarInSubpages = useNavigationPreferencesStore(
    state => state.hideGlassTabBarInSubpages,
  );
  const showTabBarLabels = settingsStorage.showTabBarLabels();
  const floatingTabBarInset =
    !isLargeScreen && glassTabBar
      ? getGlassTabBarClearance(insets.bottom, showTabBarLabels)
      : 0;
  const screenOptions = useMemo(
    () => ({
      animation: isTV ? ('shift' as const) : ('fade' as const),
      popToTopOnBlur: false,
      tabBarPosition: isLargeScreen ? ('left' as const) : ('bottom' as const),
      headerShown: false,
      freezeOnBlur: true,
      tabBarHideOnKeyboard: true,
      sceneStyle: {backgroundColor: 'transparent'},
    }),
    [isLargeScreen],
  );
  const useAndroidBlurTarget = Platform.OS === 'android' && !isTV;
  const useGlassOverlay = !isLargeScreen && glassTabBar;
  const blurTargetRef = React.useRef<View>(null);
  const [blurTarget, setBlurTarget] = useState<View | undefined>(undefined);
  const [overlayStore] = useState(createTabBarOverlayStore);

  useEffect(() => {
    if (useAndroidBlurTarget && blurTargetRef.current) {
      setBlurTarget(blurTargetRef.current);
    }
  }, [useAndroidBlurTarget]);

  const renderScreenLayout = useCallback(
    ({children, route, navigation}: TabScreenLayoutProps) => (
      <TabScreenInsetProvider
        route={route}
        navigation={navigation}
        floatingTabBarInset={floatingTabBarInset}
        hideGlassTabBarInSubpages={hideGlassTabBarInSubpages}>
        {children}
      </TabScreenInsetProvider>
    ),
    [floatingTabBarInset, hideGlassTabBarInSubpages],
  );

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) =>
      useAndroidBlurTarget && useGlassOverlay ? (
        <TabBarOverlayPublisher store={overlayStore} tabBarProps={props} />
      ) : (
        <StreamingTabBar {...props} />
      ),
    [overlayStore, useAndroidBlurTarget, useGlassOverlay],
  );

  const tabs = (
    <Tab.Navigator
      screenListeners={navigationWorkListeners}
      detachInactiveScreens
      screenLayout={renderScreenLayout}
      tabBar={renderTabBar}
      screenOptions={screenOptions}>
      <Tab.Screen
        name="HomeStack"
        component={HomeStackScreen}
        options={homeTabOptions}
      />
      <Tab.Screen
        name="SearchStack"
        component={SearchStackScreen}
        options={searchTabOptions}
      />
      <Tab.Screen
        name="WatchListStack"
        component={WatchListStackScreen}
        options={watchListTabOptions}
      />
      {!hideDownloadsTab && (
        <Tab.Screen
          name="DownloadsStack"
          component={DownloadsStackScreen}
          options={downloadsTabOptions}
        />
      )}
      <Tab.Screen
        name="SettingsStack"
        component={SettingsStackScreen}
        options={settingsTabOptions}
      />
    </Tab.Navigator>
  );

  if (!useAndroidBlurTarget) {
    return tabs;
  }

  return (
    <View style={{flex: 1}}>
      <BlurTargetView ref={blurTargetRef} style={{flex: 1}}>
        {tabs}
      </BlurTargetView>
      {useGlassOverlay ? (
        <TabBarOverlayOutlet store={overlayStore} blurTarget={blurTarget} />
      ) : null}
    </View>
  );
}

const App = () => {
  const activated = useActivationStore(state => state.activated);
  const checkingActivation = useActivationStore(state => state.checking);

  useEffect(() => {
    useActivationStore.getState().refreshStatus().catch(() => {});
  }, []);

  useEffect(() => {
    if (!checkingActivation && !activated) {
      hideBootSplash({fade: true}).catch(() => {});
    }
  }, [activated, checkingActivation]);

  useEffect(() => {
    if (!activated) return;
    void Linking.getInitialURL().then(url => {
      if (url) vegaCastService.handleInvitation(url);
    });
    const subscription = Linking.addEventListener('url', event => {
      vegaCastService.handleInvitation(event.url);
    });
    return () => subscription.remove();
  }, [activated]);
  const [hasFirebase] = useState(
    () =>
      Boolean(Constants?.expoConfig?.extra?.hasFirebase) &&
      isFirebaseNativeReady(),
  );

  useEffect(() => {
    syncParallelStreaming();
  }, []);

  // Safety fallback to ensure splash is hidden
  useEffect(() => {
    const timer = setTimeout(() => {
      hideBootSplash({fade: true}).catch(() => {});
    }, SPLASH_FALLBACK_HIDE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    migrateWatchProgressFromCacheStorage().catch(error =>
      console.warn('Watch progress migration failed:', error),
    );
  }, []);

  // Reconcile downloads once the store hydrates, then start shared folder sync.
  useEffect(() => {
    if (!activated) return;
    let reconciled = false;
    const reconcile = () => {
      if (reconciled) {
        return;
      }
      reconciled = true;
      reconcileDownloadState()
        .then(() => initializeSyncService())
        .catch(error => console.error('Download startup failed:', error));
    };

    if (useDownloadsStore.persist.hasHydrated()) {
      reconcile();
      return;
    }
    return useDownloadsStore.persist.onFinishHydration(reconcile);
  }, [activated]);

  // One AppState listener and one timer. They were registered twice, so every
  // foreground, background and 30 s tick ran the sync twice.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        endUIInteraction('app-background');
        reconcileCompletedDownloadOutputs().catch(error =>
          console.warn('Download foreground reconciliation failed:', error),
        );
        if (settingsStorage.isSyncEnabled()) {
          syncFromSharedFolder().catch(error =>
            console.warn('[VegaSync] Foreground sync failed:', error),
          );
        }
      } else {
        beginUIInteraction('app-background');
        flushInteractionCommits();
        if (settingsStorage.isSyncEnabled()) {
          publishSyncManifest().catch(error =>
            console.warn('[VegaSync] Background publish failed:', error),
          );
        }
      }
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active' && settingsStorage.isSyncEnabled()) {
        scheduleWhenIdle(() => syncFromSharedFolder());
      }
    }, 30000);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const optIn = settingsStorage.isTelemetryOptIn();
    if (hasFirebase) {
      try {
        const crashlytics = getCrashlytics();
        crashlytics && crashlytics().setCrashlyticsCollectionEnabled(optIn);
      } catch {}
      try {
        const analytics = getAnalytics();
        analytics && analytics().setAnalyticsCollectionEnabled(optIn);
      } catch {}
      try {
        const analytics = getAnalytics();
        analytics &&
          analytics().setConsent({
            analytics_storage: optIn,
            ad_storage: optIn,
            ad_user_data: optIn,
            ad_personalization: optIn,
          });
      } catch {}

      // Mark app open
      try {
        const analytics = getAnalytics();
        analytics && analytics().logAppOpen();
      } catch {}
      // Example user property: theme
      try {
        const analytics = getAnalytics();
        analytics &&
          analytics().setUserProperty('theme_preference', 'fixed-neutral');
      } catch {}

      // Initial Crashlytics log
      try {
        const crashlytics = getCrashlytics();
        crashlytics && crashlytics().log('App mounted');
      } catch {}
    }

    const unsubscribe = notifee.onForegroundEvent(({type, detail}) => {
      notificationService.actionHandler({type, detail});
    });
    notifee
      .getInitialNotification()
      .then(initialNotification => {
        if (!initialNotification) {
          return;
        }
        const pressActionId = initialNotification.pressAction?.id;
        return notificationService.actionHandler({
          type:
            pressActionId && pressActionId !== 'default'
              ? EventType.ACTION_PRESS
              : EventType.PRESS,
          detail: initialNotification,
        });
      })
      .catch(error =>
        console.warn('Failed to handle initial notification:', error),
      );
    return () => {
      unsubscribe();
    };
  }, [hasFirebase]);

  // Initialize update service
  useEffect(() => {
    if (!activated) return;
    // Start automatic update checking at app startup
    updateProvidersService.startAutomaticUpdateCheck();
    syncEpisodeCheckSchedule().catch(() => {});
    const cancelIdleCheck = scheduleWhenIdle(() => {
      checkFollowedShowsIfDue().catch(() => {});
    }, 1500);
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        checkFollowedShowsIfDue().catch(() => {});
      }
    });

    // Cleanup on unmount
    return () => {
      cancelIdleCheck();
      appStateSub.remove();
      updateProvidersService.stopAutomaticUpdateCheck();
    };
  }, [activated]);

  // Initialize DNS over HTTPS, Cloudflare WARP & ByeDPI
  useEffect(() => {
    syncDohSettings().catch(e =>
      console.warn('[DoH] Failed to sync settings:', e),
    );
    syncWarpSettings().catch(e =>
      console.warn('[WARP] Failed to sync settings:', e),
    );
    syncByeDpiSettings().catch(e =>
      console.warn('[ByeDPI] Failed to sync settings:', e),
    );
  }, []);

  // Cleanup stale update APKs on startup and check GitHub Releases only after Device Activation.
  useEffect(() => {
    void checkForUpdate;
    void checkStartupNotice;
    if (!activated) return;
    return scheduleWhenIdle(() => {
      cleanupStaleUpdateApks().catch(() => {});
      checkForAppUpdate({force: false})
        .then(outcome => {
          if (outcome.status === 'available' && outcome.update) {
            promptAvailableUpdateDialog(outcome.update);
          }
        })
        .catch(() => {});
    }, 2800);
  }, [activated]);

  useEffect(() => subscribeSourceIntent(openAddSourceScreen), []);
  useEffect(() => subscribeVideoIntent(openVideoIntent), []);
  useEffect(() => {
    if (supportsVideoIntents)
      setVideoIntentsEnabled(settingsStorage.isOpenVideosFromOtherAppsEnabled())
        .catch(error => console.warn('Failed to update video Open with support:', error));
  }, []);

  const handleNavigationReady = useCallback(async () => {
    syncTabVisibility(navigationRef.getRootState());
    if (pendingDownloadsNavigation) {
      openDownloadsScreen();
    }
    if (pendingInfoNavigation) {
      openInfoScreen(pendingInfoNavigation);
    }
    // Hide bootsplash
    await hideBootSplash({fade: true});
    const initialSource = pendingAddSource ?? (await getInitialSourceIntent());
    if (initialSource) {
      openAddSourceScreen(initialSource);
    }
    try {
      const initialVideo = pendingVideo ?? (await getInitialVideoIntent());
      if (initialVideo) openVideoIntent(initialVideo);
    } catch (error) {
      console.warn('Failed to open incoming video:', error);
    }
    // Track initial screen
    if (hasFirebase) {
      await logScreenView();
    }
  }, [hasFirebase]);

  const handleNavigationStateChange = useCallback(async () => {
    syncTabVisibility(navigationRef.getRootState());
    useTitlePreviewStore.getState().dismissPreview();
    if (hasFirebase) {
      await logScreenView();
    }
  }, [hasFirebase]);

function ThemedAppShell({
  onReady,
  onStateChange,
  activated,
  checkingActivation,
}: {
  onReady: () => void;
  onStateChange: () => void;
  activated: boolean;
  checkingActivation: boolean;
}) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const dynamicNavigationTheme = useMemo(
    () => ({
      fonts: navigationFonts,
      dark: isDark,
      colors: {
        background: 'transparent',
        card: colors.surfaceContainer,
        primary: colors.primary,
        text: colors.onSurface,
        border: colors.outlineVariant,
        notification: colors.primary,
      },
    }),
    [colors.onSurface, colors.outlineVariant, colors.primary, colors.surfaceContainer, isDark],
  );

  return (
    <>
      <SystemBars style={isDark ? 'light' : 'dark'} />
      <AppDialogHost />
      <GlobalErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView
            style={{flex: 1, backgroundColor: colors.background}}>
            <AmbientBackdrop />
            {checkingActivation ? null : !activated ? (
              <DeviceActivationScreen />
            ) : (
              <>
                <NavigationContainer
                  ref={navigationRef}
                  onReady={onReady}
                  onStateChange={onStateChange}
                  theme={dynamicNavigationTheme}>
                  <Stack.Navigator
                    screenListeners={navigationWorkListeners}
                    screenOptions={rootStackScreenOptions}>
                    <Stack.Screen name="TabStack" component={TabStack} />
                    <Stack.Screen
                      name="Player"
                      component={Player}
                      options={playerScreenOptions}
                    />
                  </Stack.Navigator>
                </NavigationContainer>
                {/* Global WAF / captcha solving dialog, triggered by providers via
                  providerContext.openWebView */}
                <VerificationConsentDialog />
                <WafWebViewDialog />
                <RemoteVolumeToast />
                <TitlePreviewHost />
                {/* Isolated realm that runs untrusted provider code. Must stay
                  mounted for the app lifetime: every provider call is dispatched
                  into it. */}
                <ProviderSandboxHost />
              </>
            )}
          </GestureHandlerRootView>
        </QueryClientProvider>
      </GlobalErrorBoundary>
    </>
  );
}

  return (
    <SafeAreaProvider>
      <M3ThemeProvider>
        <ThemedAppShell
          activated={activated}
          checkingActivation={checkingActivation}
          onReady={handleNavigationReady}
          onStateChange={handleNavigationStateChange}
        />
      </M3ThemeProvider>
    </SafeAreaProvider>
  );
};

export default App;
