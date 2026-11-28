import {useStagedHomeRows} from '../../lib/hooks/useStagedHomeRows';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {type ProviderExtension} from '../../lib/storage/extensionStorage';
import {
  beginUIInteraction,
  endUIInteraction,
} from '../../lib/performance/idleWork';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {BlurTargetView} from 'expo-blur';
import {FlashList} from '@shopify/flash-list';
import Slider from '../../components/Slider';
import {resolveSectionPresentation} from '../../lib/home/sectionPresentation';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import useTitlePreviewStore from '../../lib/zustand/titlePreviewStore';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import HeroOptimized from '../../components/Hero';
import {mainStorage} from '../../lib/storage';
import useContentStore from '../../lib/zustand/contentStore';
import useHeroStore from '../../lib/zustand/herostore';
import {syncFromSharedFolder} from '../../lib/sync/syncService';
import {
  useHomePageData,
  getRandomHeroPosts,
  clearHeroCache,
} from '../../lib/hooks/useHomePageData';
import ProviderSourcesPopup from '../../components/ProviderSourcesPopup';
import type {AccountPopupRoute} from '../../components/AccountPopup';
import BackToTopButton from '../../components/BackToTopButton';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {HomeStackParamList} from '../../App';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {Post} from '../../lib/providers/types';
import Tutorial from '../../components/Touturial';
import {QueryErrorBoundary} from '../../components/ErrorBoundary';
import {StatusBar} from 'expo-status-bar';
import AppText from '../../components/ui/Text';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import ContinueWatching from '../../components/ContinueWatching';
import StatusBarScrim from '../../components/ui/StatusBarScrim';
import {isTV} from '../../lib/tv/constants';
import useNavigationPreferencesStore from '../../lib/zustand/navigationPreferencesStore';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';

type Props = NativeStackScreenProps<HomeStackParamList, 'Home'>;

type HomeRow = {
  key: string;
  isLoading: boolean;
  title: string;
  filter: string;
  posts: Post[];
  error?: string;
  deferPosts?: boolean;
};

const EMPTY_POSTS: Post[] = [];

const homeRowKey = (row: HomeRow) => row.key;

// Phones share recycling pools per section presentation mode; TV retains per-row keys.
const homeRowType = (row: HomeRow) =>
  isTV
    ? row.key
    : row.isLoading
      ? 'loading'
      : resolveSectionPresentation({
          title: row.title,
          filter: row.filter,
          posts: row.posts,
        }).mode;

// TV focus can only move to rows that are mounted. Keep about two rows ahead
// ready so fast D-pad presses do not run past the rendered content.
const HOME_DRAW_DISTANCE = isTV ? 800 : 250;

const Home = ({navigation}: Props) => {
  const holdPreviewActive = useTitlePreviewStore(state => state.activePreview?.dismissOnRelease === true);
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const floatingTabBarInset = useFloatingTabBarInset();
  const isFocused = useIsFocused();
  const flashListRef = React.useRef<any>(null);
  const homeBlurRef = React.useRef<View | null>(null);
  const BlurHost = BlurTargetView ?? View;
  const [statusBarScrimVisible, setStatusBarScrimVisible] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [accountPopupMounted, setAccountPopupMounted] = useState(false);
  // Keep Home controls/hero paused until the closing slide completes.
  const [drawerSceneActive, setDrawerSceneActive] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [isAtTop, setIsAtTop] = useState(true);
  const [heroVisible, setHeroVisible] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const showContinueWatching = useNavigationPreferencesStore(
    state => state.showContinueWatching,
  );

  // Memoize static values
  const disableDrawer = useMemo(
    () => mainStorage.getBool('disableDrawer') || false,
    [],
  );

  const provider = useBrowsingProvider();
  const pendingProvider = React.useRef<ProviderExtension | null>(null);
  const selectProvider = useCallback((item: ProviderExtension) => {
    pendingProvider.current = item;
    setIsDrawerOpen(false);
  }, []);
  const finishDrawerTransition = useCallback((closing: boolean) => {
    endUIInteraction('home-drawer');
    if (closing) {
      setIsDrawerOpen(false);
      setDrawerSceneActive(false);
    }
    if (closing && pendingProvider.current) {
      const selected = pendingProvider.current;
      pendingProvider.current = null;
      useContentStore.getState().setProvider(selected);
    }
  }, []);
  const installedProviders = useVisibleInstalledProviders();
  const hasInstalledProviders = useContentStore(state => state.installedProviders.length > 0);
  const setHeroes = useHeroStore(state => state.setHeroes);

  // React Query for home page data with better error handling
  const {
    data: homeData = [],
    isLoading,
    catalog: skeletonCatalog,
    error,
    refetch,
    // isStale,
  } = useHomePageData({
    provider,
    enabled: !!(installedProviders?.length && provider?.value),
  });

  useEffect(
    () => () => {
      [
        'home-scroll',
        'home-momentum',
        'home-drawer',
        'home-drawer-gesture',
      ].forEach(endUIInteraction);
    },
    [],
  );

  // Memoized scroll handler
  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    setStatusBarScrimVisible(offsetY > 12);
    setIsAtTop(offsetY <= 0);
    setHeroVisible(offsetY < 500);
    setShowBackToTop(offsetY > 720);
  }, []);

  const handleBackToTop = useCallback(() => {
    flashListRef.current?.scrollToOffset?.({
      offset: 0,
      animated: true,
    });
  }, []);

  // Heroes are kept per provider, so a refetch does not pick new ones.
  const heroPosts = useMemo(
    () => getRandomHeroPosts(homeData, provider?.value),
    [homeData, provider?.value],
  );

  React.useEffect(() => {
    setHeroes(heroPosts);
  }, [heroPosts, setHeroes]);

  useFocusEffect(
    useCallback(() => {
      return scheduleWhenIdle(() => syncFromSharedFolder());
    }, []),
  );

  // Optimized refresh handler
  // Promise chain instead of try/finally: React Compiler skips any component
  // that contains a finally clause.
  const handleRefresh = useCallback(() => {
    setManualRefreshing(true);
    const refresh = async () => {
      // Clear hero cache to get a new random hero on refresh
      clearHeroCache(provider?.value);
      await Promise.race([
        Promise.allSettled([
          refetch(),
          syncFromSharedFolder().catch(e =>
            console.warn('[VegaSync] Home refresh sync failed:', e),
          ),
        ]),
        new Promise(resolve => setTimeout(resolve, 10000)),
      ]);
    };
    return refresh()
      .catch(refreshError => {
        console.error('Error refreshing home data:', refreshError);
      })
      .then(() => {
        setTimeout(() => {
          setManualRefreshing(false);
        }, 50);
      });
  }, [refetch, provider.value]);

  // Rows of the vertical list. The list mounts only the rows near the screen,
  // so opening Home no longer builds every catalog row and its posters at once.
  const rows = useMemo<HomeRow[]>(
    () =>
      isLoading
        ? skeletonCatalog.map((item, index) => ({
            key: JSON.stringify([
              provider.source?.author,
              provider.value,
              item.filter,
              index,
            ]),
            isLoading: true,
            title: item.title,
            filter: item.filter,
            posts: EMPTY_POSTS,
          }))
        : homeData.map((item, index) => ({
            key: JSON.stringify([
              provider.source?.author,
              provider.value,
              item.filter,
              index,
            ]),
            isLoading: !!item.isLoading,
            title: item.title,
            filter: item.filter,
            posts: item.Posts,
            error: item.error,
          })),
    [
      isLoading,
      skeletonCatalog,
      homeData,
      provider.value,
      provider.source?.author,
    ],
  );

  const staged = useStagedHomeRows(rows, JSON.stringify([
    provider.source?.author, provider.source?.url, provider.value, provider.version,
  ]), !isTV, isFocused);
  const providerValue = provider?.value;
  const renderRow = useCallback(
    ({item, index}: {item: HomeRow; index: number}) => (
      <Slider
        isLoading={item.isLoading}
        title={item.title}
        posts={item.posts}
        filter={item.filter}
        providerValue={providerValue}
        scrollKey={item.key}
        rowIndex={index}
        error={item.error}
        deferPosts={item.deferPosts}
        enableHoldPreview
      />
    ),
    [providerValue],
  );

  const handleJumpToCatalog = useCallback(
    (index: number, row: HomeRow) => {
      if (flashListRef.current?.scrollToIndex) {
        try {
          flashListRef.current.scrollToIndex({
            index,
            animated: true,
            viewPosition: 0.05,
          });
          return;
        } catch {
          // Fall back to category screen when target row is not measured yet.
        }
      }
      if (row.filter && row.filter !== 'recent' && navigation?.navigate) {
        navigation.navigate('ScrollList', {
          title: row.title,
          filter: row.filter,
          providerValue,
          isSearch: false,
        });
      }
    },
    [navigation, providerValue],
  );

  const openDrawer = useCallback(() => {
    setIsAccountOpen(false);
    setDrawerSceneActive(true);
    setIsDrawerOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const openAccountPopup = useCallback(() => {
    setIsDrawerOpen(false);
    setAccountPopupMounted(true);
    setIsAccountOpen(true);
  }, []);
  const closeAccountPopup = useCallback(() => setIsAccountOpen(false), []);
  const navigateFromAccountPopup = useCallback(
    (route: AccountPopupRoute) => {
      const parentNav = navigation.getParent?.() as any;
      if (parentNav?.navigate) {
        if (route === 'Settings') {
          parentNav.navigate('SettingsStack');
        } else {
          parentNav.navigate('SettingsStack', {screen: route});
        }
      }
    },
    [navigation],
  );
  const startDrawerTransition = useCallback(() => beginUIInteraction('home-drawer'), []);

  useEffect(() => {
    if (!isFocused && isDrawerOpen) {
      setIsDrawerOpen(false);
    }
    if (!isFocused && isAccountOpen) {
      setIsAccountOpen(false);
    }
  }, [isFocused, isDrawerOpen, isAccountOpen]);

  // Memoized error message - only show if there is no cached data and an error occurred
  const errorComponent = useMemo(() => {
    if (homeData.length > 0 || isLoading || !error) {
      return null;
    }

    return (
      <View className="m-4 min-h-64 flex-1 items-center justify-center rounded-3xl bg-m3-error-container p-4">
        <AppText
          role="titleMediumEmphasized"
          className="text-center text-m3-on-error-container">
          {error?.message || 'Failed to load content'}
        </AppText>
        <AppText
          role="bodyMedium"
          className="mt-1 text-center text-m3-on-error-container">
          Pull to refresh and try again
        </AppText>
      </View>
    );
  }, [error, isLoading, homeData.length]);

  // Early return for no providers
  if (
    !installedProviders ||
    installedProviders.length === 0 ||
    !provider?.value
  ) {
    return <ScrollView contentContainerStyle={{flexGrow: 1, paddingTop: isTV ? 12 : 32, paddingBottom: isTV ? 0 : floatingTabBarInset}}>
      {showContinueWatching && <ContinueWatching localOnly />}
      <View style={{flex: 1, minHeight: 400}}>
        {hasInstalledProviders && installedProviders.length === 0 ? (
          <AppText role="bodyLarge" style={{padding: 20, color: colors.onSurfaceVariant}}>
            Your installed providers are hidden. Change the 18+ provider setting in Preferences.
          </AppText>
        ) : <Tutorial />}
      </View>
    </ScrollView>;
  }

  return (
    <QueryErrorBoundary>
      <GestureHandlerRootView style={{flex: 1}}>
        <StatusBarScrim visible={statusBarScrimVisible} />
        <View className="flex-1 bg-transparent">
          <BlurHost ref={homeBlurRef} style={{flex: 1}}>
            <StatusBar style={isDark || (isFocused && !statusBarScrimVisible) ? 'light' : 'dark'} />

            <FlashList
              ref={flashListRef}
              scrollEnabled={!holdPreviewActive}
              data={staged.rows}
              onViewableItemsChanged={staged.onViewableItemsChanged}
              renderItem={renderRow}
              keyExtractor={homeRowKey}
              getItemType={homeRowType}
              drawDistance={HOME_DRAW_DISTANCE}
              maxItemsInRecyclePool={isTV ? undefined : 4}
              onScrollBeginDrag={() => beginUIInteraction('home-scroll')}
              onScrollEndDrag={() => endUIInteraction('home-scroll')}
              onMomentumScrollBegin={() => beginUIInteraction('home-momentum')}
              onMomentumScrollEnd={() => endUIInteraction('home-momentum')}
              onScroll={handleScroll}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              style={{backgroundColor: 'transparent'}}
              contentContainerStyle={{paddingBottom: isTV ? 120 : 32 + floatingTabBarInset}}
              refreshControl={
                <RefreshControl
                  colors={[colors.primary]}
                  tintColor={colors.primary}
                  progressBackgroundColor={colors.surfaceContainer}
                  refreshing={manualRefreshing}
                  onRefresh={handleRefresh}
                  enabled={isAtTop || manualRefreshing}
                />
              }
              ListHeaderComponent={
                <>
                  <HeroOptimized
                    isDrawerOpen={drawerSceneActive}
                    isAccountOpen={isAccountOpen}
                    isVisible={heroVisible}
                    onOpenDrawer={openDrawer}
                    onOpenAccount={openAccountPopup}
                  />
                  {!isTV && rows.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{
                        gap: 8,
                        paddingHorizontal: 20,
                        paddingTop: 14,
                        paddingBottom: 2,
                      }}>
                      {rows.map((row, idx) => (
                          <TouchableOpacity
                            key={row.key}
                            activeOpacity={0.74}
                            accessibilityRole="button"
                            accessibilityLabel={`Jump to ${row.title}`}
                            onPress={() => handleJumpToCatalog(idx, row)}
                            style={{
                              alignItems: 'center',
                              backgroundColor:
                                idx === 0
                                  ? colors.primaryContainer
                                  : glass.pillFill,
                              borderColor:
                                idx === 0
                                  ? colors.outlineVariant
                                  : glass.border,
                              borderRadius: 999,
                              borderWidth: 1,
                              flexDirection: 'row',
                              gap: 6,
                              paddingHorizontal: 14,
                              paddingVertical: 7,
                            }}>
                            {idx === 0 ? (
                              <View
                                style={{
                                  backgroundColor: colors.primary,
                                  borderRadius: 3,
                                  height: 6,
                                  width: 6,
                                }}
                              />
                            ) : null}
                            <AppText
                              role="labelMediumEmphasized"
                              numberOfLines={1}
                              style={{
                                color:
                                  idx === 0
                                    ? colors.onPrimaryContainer
                                    : colors.onSurface,
                              }}>
                              {row.title}
                            </AppText>
                          </TouchableOpacity>
                      ))}
                    </ScrollView>
                  ) : null}
                  {showContinueWatching && <ContinueWatching />}
                </>
              }
              ListFooterComponent={
                <View className="pb-8">
                  {errorComponent}
                  <View className="h-8" />
                </View>
              }
            />
          </BlurHost>

          <BackToTopButton
            visible={showBackToTop && !isDrawerOpen && !isAccountOpen}
            bottomInset={floatingTabBarInset}
            onPress={handleBackToTop}
          />

          {!disableDrawer && (
            <ProviderSourcesPopup
              visible={isDrawerOpen}
              blurTarget={homeBlurRef}
              onClose={closeDrawer}
              onSelectProvider={selectProvider}
              onTransitionStart={startDrawerTransition}
              onTransitionEnd={finishDrawerTransition}
            />
          )}

          {accountPopupMounted &&
            (() => {
              const AccountPopup = require('../../components/AccountPopup').default;
              return (
                <AccountPopup
                  visible={isAccountOpen}
                  blurTarget={homeBlurRef}
                  onClose={closeAccountPopup}
                  onOpenSources={openDrawer}
                  onNavigate={navigateFromAccountPopup}
                />
              );
            })()}
        </View>
      </GestureHandlerRootView>
    </QueryErrorBoundary>
  );
};

export default React.memo(Home);
