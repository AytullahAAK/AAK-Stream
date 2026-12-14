import {useStagedHomeRows} from '../../lib/hooks/useStagedHomeRows';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {type ProviderExtension} from '../../lib/storage/extensionStorage';
import {
  beginUIInteraction,
  endUIInteraction,
} from '../../lib/performance/idleWork';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {FlashList} from '@shopify/flash-list';
import Slider from '../../components/Slider';
import {resolveSectionPresentation} from '../../lib/home/sectionPresentation';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import useTitlePreviewStore from '../../lib/zustand/titlePreviewStore';
import {useOverlayStore} from '../../lib/zustand/overlayStore';

let HomeBlurTargetView: React.ComponentType<any> = View;
try {
  HomeBlurTargetView = require('expo-blur')?.BlurTargetView ?? View;
} catch {
  HomeBlurTargetView = View;
}
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import HeroOptimized from '../../components/Hero';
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
import {Post} from '../../lib/providers/types';
import Tutorial from '../../components/Touturial';
import {QueryErrorBoundary} from '../../components/ErrorBoundary';
import {StatusBar} from 'expo-status-bar';
import AppText from '../../components/ui/Text';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import ContinueWatching from '../../components/ContinueWatching';
import AmbientBackdrop from '../../components/AmbientBackdrop';
import StatusBarScrim from '../../components/ui/StatusBarScrim';
import {useAdaptivePerformanceStore} from '../../lib/performance/adaptivePerformance';

let CachedAccountPopupComponent: React.ComponentType<any> | null = null;
const getAccountPopupComponent = () => {
  if (!CachedAccountPopupComponent) {
    CachedAccountPopupComponent = require('../../components/AccountPopup').default;
  }
  return CachedAccountPopupComponent;
};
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
const HOME_DRAW_DISTANCE = isTV ? 760 : 320;

const CHIPS_CONTENT_STYLE = {
  gap: 8,
  paddingHorizontal: 20,
  paddingTop: 14,
  paddingBottom: 2,
} as const;

const HomeCatalogChip = React.memo(function HomeCatalogChip({
  row,
  index,
  isSelected,
  isDark,
  selectionFill,
  borderStrong,
  fill,
  border,
  primary,
  selectedTextColor,
  textColor,
  onJump,
}: {
  row: HomeRow;
  index: number;
  isSelected: boolean;
  isDark: boolean;
  selectionFill: string;
  borderStrong: string;
  fill: string;
  border: string;
  primary: string;
  selectedTextColor: string;
  textColor: string;
  onJump: (index: number, row: HomeRow) => void;
}) {
  const handlePress = useCallback(() => onJump(index, row), [index, onJump, row]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Jump to ${row.title}`}
      hitSlop={{top: 4, bottom: 4, left: 2, right: 2}}
      onPress={handlePress}
      android_ripple={{
        color: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
        borderless: false,
      }}
      style={{
        alignItems: 'center',
        backgroundColor: isSelected ? selectionFill : fill,
        borderColor: isSelected ? borderStrong : border,
        borderRadius: 999,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 6,
        minHeight: 36,
        overflow: 'hidden',
        paddingHorizontal: 14,
        paddingVertical: 7,
      }}>
      {isSelected ? (
        <View
          style={{
            backgroundColor: primary,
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
          color: isSelected ? selectedTextColor : textColor,
        }}>
        {row.title}
      </AppText>
    </Pressable>
  );
});

const HomeListHeader = React.memo(function HomeListHeader({
  drawerSceneActive,
  isAccountOpen,
  holdPreviewActive,
  openDrawer,
  openAccountPopup,
  rows,
  isDark,
  glass,
  primary,
  onSecondaryContainer,
  onSurfaceVariant,
  onJumpToCatalog,
  showContinueWatching,
}: {
  drawerSceneActive: boolean;
  isAccountOpen: boolean;
  holdPreviewActive: boolean;
  openDrawer: () => void;
  openAccountPopup: () => void;
  rows: HomeRow[];
  isDark: boolean;
  glass: ReturnType<typeof getThemeFromColors>['glass'];
  primary: string;
  onSecondaryContainer: string;
  onSurfaceVariant: string;
  onJumpToCatalog: (index: number, row: HomeRow) => void;
  showContinueWatching: boolean;
}) {
  return (
    <>
      <HeroOptimized
        isDrawerOpen={drawerSceneActive}
        isAccountOpen={isAccountOpen}
        paused={isAccountOpen || holdPreviewActive}
        onOpenDrawer={openDrawer}
        onOpenAccount={openAccountPopup}
      />
      {!isTV && rows.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={CHIPS_CONTENT_STYLE}>
          {rows.map((row, idx) => (
            <HomeCatalogChip
              key={row.key}
              row={row}
              index={idx}
              isSelected={idx === 0}
              isDark={isDark}
              selectionFill={glass.selectionFill}
              borderStrong={glass.borderStrong}
              fill={glass.fill}
              border={glass.border}
              primary={primary}
              selectedTextColor={onSecondaryContainer}
              textColor={onSurfaceVariant}
              onJump={onJumpToCatalog}
            />
          ))}
        </ScrollView>
      ) : null}
      {showContinueWatching && <ContinueWatching />}
    </>
  );
});

const Home = ({navigation}: Props) => {
  const holdPreviewActive = useTitlePreviewStore(state => state.activePreview?.dismissOnRelease === true);
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const floatingTabBarInset = useFloatingTabBarInset();
  const isFocused = useIsFocused();
  const flashListRef = React.useRef<any>(null);
  const [statusBarScrimVisible, setStatusBarScrimVisible] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [capsulePrewarmed, setCapsulePrewarmed] = useState(false);
  const [drawerSceneActive, setDrawerSceneActive] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [accountPopupMounted, setAccountPopupMounted] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [isAtTop, setIsAtTop] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const homeBlurTargetRef = React.useRef<View>(null);
  const [homeBlurTarget, setHomeBlurTarget] = useState<View | undefined>(undefined);
  useEffect(() => {
    if (!isTV && Platform.OS === 'android' && homeBlurTargetRef.current) {
      setHomeBlurTarget(homeBlurTargetRef.current);
    }
  }, []);
  const showContinueWatching = useNavigationPreferencesStore(
    state => state.showContinueWatching,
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

  useEffect(() => {
    const cancelIcons = scheduleWhenIdle(
      () => {
        try {
          require('../../lib/performance/startupWarmup').preloadProviderCapsuleAssets?.();
        } catch {}
      },
      100,
      false,
    );
    const cancelWarmMount = scheduleWhenIdle(
      () => setCapsulePrewarmed(true),
      260,
      false,
    );
    return () => {
      cancelIcons();
      cancelWarmMount();
    };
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

  const scrimVisibleRef = React.useRef(false);
  const atTopRef = React.useRef(true);
  const heroVisibleRef = React.useRef(true);
  const showBackToTopRef = React.useRef(false);

  // Threshold-guarded scroll handler: avoids React setState on every 16ms frame.
  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;

    const nextScrim = offsetY > 12;
    if (nextScrim !== scrimVisibleRef.current) {
      scrimVisibleRef.current = nextScrim;
      setStatusBarScrimVisible(nextScrim);
    }

    const nextAtTop = offsetY <= 0;
    if (nextAtTop !== atTopRef.current) {
      atTopRef.current = nextAtTop;
      setIsAtTop(nextAtTop);
    }

    const nextHeroVisible = offsetY < 500;
    if (nextHeroVisible !== heroVisibleRef.current) {
      heroVisibleRef.current = nextHeroVisible;
      useOverlayStore.getState().setHeroInViewport(nextHeroVisible);
    }

    const nextBackToTop = offsetY > 720;
    if (nextBackToTop !== showBackToTopRef.current) {
      showBackToTopRef.current = nextBackToTop;
      setShowBackToTop(nextBackToTop);
    }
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
            key: `${provider.source?.author ?? ''}:${provider.value}:${item.filter}:${index}`,
            isLoading: true,
            title: item.title,
            filter: item.filter,
            posts: EMPTY_POSTS,
          }))
        : homeData.map((item, index) => ({
            key: `${provider.source?.author ?? ''}:${provider.value}:${item.filter}:${index}`,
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
  const closeDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);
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

  const drawDistanceScale = useAdaptivePerformanceStore(
    state => state.policy.drawDistanceScale,
  );
  const handleScrollBeginDrag = useCallback(
    () => beginUIInteraction('home-scroll'),
    [],
  );
  const handleScrollEndDrag = useCallback(
    () => endUIInteraction('home-scroll'),
    [],
  );
  const handleMomentumScrollBegin = useCallback(
    () => beginUIInteraction('home-momentum'),
    [],
  );
  const handleMomentumScrollEnd = useCallback(
    () => endUIInteraction('home-momentum'),
    [],
  );
  const listContentContainerStyle = useMemo(
    () => ({paddingBottom: isTV ? 120 : 32 + floatingTabBarInset}),
    [floatingTabBarInset],
  );
  const listFooterElement = useMemo(
    () => (
      <View className="pb-8">
        {errorComponent}
        <View className="h-8" />
      </View>
    ),
    [errorComponent],
  );
  const listHeaderElement = useMemo(
    () => (
      <HomeListHeader
        drawerSceneActive={drawerSceneActive}
        isAccountOpen={isAccountOpen}
        holdPreviewActive={holdPreviewActive}
        openDrawer={openDrawer}
        openAccountPopup={openAccountPopup}
        rows={rows}
        isDark={isDark}
        glass={glass}
        primary={colors.primary}
        onSecondaryContainer={colors.onSecondaryContainer}
        onSurfaceVariant={colors.onSurfaceVariant}
        onJumpToCatalog={handleJumpToCatalog}
        showContinueWatching={showContinueWatching}
      />
    ),
    [
      drawerSceneActive,
      isAccountOpen,
      holdPreviewActive,
      openDrawer,
      openAccountPopup,
      rows,
      isDark,
      glass,
      colors.primary,
      colors.onSecondaryContainer,
      colors.onSurfaceVariant,
      handleJumpToCatalog,
      showContinueWatching,
    ],
  );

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
      <View style={{flex: 1, backgroundColor: colors.background}}>
        <HomeBlurTargetView
          ref={homeBlurTargetRef}
          style={{flex: 1, backgroundColor: 'transparent'}}>
          <AmbientBackdrop paused={!isFocused || drawerSceneActive || isAccountOpen} />
          <StatusBarScrim visible={statusBarScrimVisible} />
          <StatusBar style={isDark || (isFocused && !statusBarScrimVisible) ? 'light' : 'dark'} />

          <FlashList
            ref={flashListRef}
            scrollEnabled={!holdPreviewActive}
            data={staged.rows}
            onViewableItemsChanged={staged.onViewableItemsChanged}
            renderItem={renderRow}
            keyExtractor={homeRowKey}
            getItemType={homeRowType}
            drawDistance={Math.round(HOME_DRAW_DISTANCE * drawDistanceScale)}
            maxItemsInRecyclePool={isTV ? undefined : 4}
            onScrollBeginDrag={handleScrollBeginDrag}
            onScrollEndDrag={handleScrollEndDrag}
            onMomentumScrollBegin={handleMomentumScrollBegin}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            style={{backgroundColor: 'transparent'}}
            contentContainerStyle={listContentContainerStyle}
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
            ListHeaderComponent={listHeaderElement}
            ListFooterComponent={listFooterElement}
          />
        </HomeBlurTargetView>

        <BackToTopButton
          visible={showBackToTop && !isDrawerOpen && !isAccountOpen}
          bottomInset={floatingTabBarInset}
          blurTarget={homeBlurTarget}
          onPress={handleBackToTop}
        />

        <ProviderSourcesPopup
          visible={isDrawerOpen}
          prewarmed={capsulePrewarmed}
          blurTarget={homeBlurTarget}
          onClose={closeDrawer}
          onSelectProvider={selectProvider}
          onTransitionStart={startDrawerTransition}
          onTransitionEnd={finishDrawerTransition}
        />

        {accountPopupMounted
          ? React.createElement(getAccountPopupComponent()!, {
              visible: isAccountOpen,
              blurTarget: homeBlurTarget,
              onClose: closeAccountPopup,
              onOpenSources: openDrawer,
              onNavigate: navigateFromAccountPopup,
            })
          : null}
      </View>
    </QueryErrorBoundary>
  );
};

export default React.memo(Home);
