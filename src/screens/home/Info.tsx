import {isExcludedQuality} from '../../lib/streamQuality';
import {useFocusEffect, useIsFocused, useNavigation} from '@react-navigation/native';
import {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BackHandler,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  ToastAndroid,
  UIManager,
  View,
  findNodeHandle,
} from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {HomeStackParamList, RootStackParamList, TabStackParamList} from '../../App';
import {downloadOutputExists} from '../../lib/downloadDestination';
import {
  buildOfflinePlayerParamsForDownload,
  findCompletedDownloadForInfo,
} from '../../lib/player/offlineContinueWatching';
import useDownloadsStore from '../../lib/zustand/downloadsStore';
import Button from '../../components/ui/Button';
import AppText from '../../components/ui/Text';
import {QueryErrorBoundary} from '../../components/ErrorBoundary';
import SeasonList from '../../components/SeasonList';
import ScreenOverlayHost from '../../components/ScreenOverlayHost';
import LocalEpisodeList from '../../components/local-content/LocalEpisodeList';
import SkeletonLoader from '../../components/Skeleton';
import {useContentDetails} from '../../lib/hooks/useContentInfo';
import {
  normalizeTitleKey,
  useRecommendations,
  type RecommendedTitleItem,
} from '../../lib/hooks/useRecommendations';
import {providerManager} from '../../lib/services/ProviderManager';
import {useArtworkShape} from '../../lib/hooks/useHomePageData';
import {useInfoAccent} from '../../lib/hooks/useInfoAccent';
import type {EpisodeLink, Link} from '../../lib/providers/types';
import {settingsStorage} from '../../lib/storage';
import useContentStore from '../../lib/zustand/contentStore';
import useWatchListStore from '../../lib/zustand/watchListStore';
import {M3PaletteContext, useM3Colors} from '../../theme/M3PaletteContext';
import type {MaterialColors} from '../../theme/colors';
import {buildDetailPalette} from '../../theme/detailPalette';
import {useSmoothedPalette} from '../../theme/colorTransition';
import {useAdaptivePerformanceStore} from '../../lib/performance/adaptivePerformance';
import {getThemeFromColors} from '../../theme/tokens';
import ContentOverview from './components/ContentOverview';
import RecommendedTab from './components/RecommendedTab';
import InfoStoryModal from './components/InfoStoryModal';
import LibraryCollectionDialog from '../../components/library/LibraryCollectionDialog';
import ProviderMetadataDialog from '../../components/metadata/ProviderMetadataDialog';
import LocalMetadataDialog from '../../components/metadata/LocalMetadataDialog';
import InfoSkeleton from './components/InfoSkeleton';
import AmbientBackdrop from '../../components/AmbientBackdrop';
import BackToTopButton from '../../components/BackToTopButton';
import StatusBarScrim from '../../components/ui/StatusBarScrim';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from '../../components/ui/LiquidGlassBackdrop';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';

type Props = NativeStackScreenProps<HomeStackParamList, 'Info'>;

export default function Info({route, navigation}: Props): React.JSX.Element {
  const colors = useM3Colors();
  const floatingTabBarInset = useFloatingTabBarInset();
  const searchNavigation =
    useNavigation<NativeStackNavigationProp<TabStackParamList>>();
  const provider = useContentStore(state => state.provider);
  const installedProviders = useContentStore(state => state.installedProviders);
  const setItemCollections = useWatchListStore(
    state => state.setItemCollections,
  );
  const removeItem = useWatchListStore(state => state.removeItem);
  // Id of the only category, or undefined when there are none or several.
  const onlyCollectionId = useWatchListStore(state =>
    state.collections.length === 1 ? state.collections[0].id : undefined,
  );
  const providerValue = route.params.provider || provider.value;
  const {
    info,
    meta,
    metadataSource,
    isLoading,
    isMetaLoading,
    isSynopsisLoading,
    error,
    refetch,
    localTitle,
  } = useContentDetails(route.params.link, providerValue);
  const remoteInLibrary = useWatchListStore(state =>
    state.watchList.some(item => item.link === route.params.link),
  );
  const inLibrary = localTitle ? localTitle.inLibrary !== false : remoteInLibrary;
  const [collectionPickerVisible, setCollectionPickerVisible] = useState(false);
  const [activeSeasonIndex, setActiveSeasonIndex] = useState(0);
  const [activeSeasonEpisodes, setActiveSeasonEpisodes] = useState<
    EpisodeLink[]
  >([]);
  const [metadataMenuVisible, setMetadataMenuVisible] = useState(false);
  const [readMore, setReadMore] = useState(false);
  const [storyVisible, setStoryVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'sources' | 'recommended'>('sources');
  const [resolvingRecId, setResolvingRecId] = useState<string | null>(null);
  const [contentSectionReady, setContentSectionReady] = useState(isTV);
  const screenFocused = useIsFocused();

  useEffect(() => {
    if (isTV) {
      setContentSectionReady(true);
      return;
    }
    const cancelIdle = scheduleWhenIdle(
      () => setContentSectionReady(true),
      0,
      true,
    );
    const fallbackTimer = setTimeout(() => setContentSectionReady(true), 220);
    return () => {
      cancelIdle();
      clearTimeout(fallbackTimer);
    };
  }, [route.params.link]);
  const backButtonRef = useRef<View>(null);
  const registerBackFocus = useCallback(() => {
    if (!isTV || !screenFocused) return;
    const handle = findNodeHandle(backButtonRef.current);
    if (handle) useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
  }, [screenFocused]);

  useFocusEffect(useCallback(() => {
    if (!isTV) return;
    // The back button takes first focus through hasTVPreferredFocus. On return
    // from Player, the focused episode restores itself, so do not move focus.
    return () => {
      const handle = findNodeHandle(backButtonRef.current);
      const store = useTVNavigationStore.getState();
      if (handle && store.activeScreenFocusHandle === handle) {
        store.setActiveScreenFocusHandle(null);
      }
    };
  }, []));
  const exploreRef = useRef<View>(null);
  const closeStory = useCallback(() => {
    setStoryVisible(false);
    if (isTV) {
      setTimeout(() => {
        const handle = findNodeHandle(exploreRef.current);
        if (handle) {
          UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
        }
      }, 100);
    }
  }, []);
  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlight = useRef(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [isAtTop, setIsAtTop] = useState(true);
  const [statusBarScrimVisible, setStatusBarScrimVisible] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const isAtTopRef = useRef(true);
  const statusBarScrimRef = useRef(false);
  const showBackToTopRef = useRef(false);
  const infoListRef = useRef<FlatList<any>>(null);
  const dynamicInfoAccentEnabled = settingsStorage.isDynamicInfoAccentEnabled();
  const usingProviderMetadata = metadataSource === 'provider';
  const {accent: imageAccent} = useInfoAccent({
    poster: route.params.poster,
    background: isMetaLoading
      ? undefined
      : (!usingProviderMetadata
          ? meta?.background || meta?.poster
          : undefined) || info?.image,
    pageKey: `${providerValue}:${route.params.link}`,
    enabled: dynamicInfoAccentEnabled,
  });
  const contentProviderName = useMemo(
    () =>
      providerValue === 'local' ? 'Local content' : installedProviders.find(item => item.value === providerValue)
        ?.display_name || providerValue,
    [installedProviders, providerValue],
  );

  const displayTitle =
    (!usingProviderMetadata ? meta?.name : undefined) || info?.title;
  const displayLogo =
    (!usingProviderMetadata ? meta?.logo : undefined) || info?.logo;
  const synopsis =
    (!usingProviderMetadata ? meta?.description : undefined) ||
    info?.synopsis ||
    'No synopsis available';
  const posterImage =
    (!usingProviderMetadata ? meta?.poster : undefined) ||
    info?.poster ||
    route.params.poster ||
    info?.image ||
    'https://placehold.jp/24/0D0F14/F5F3EE/500x750.png?text=AAK';
  const backgroundImage =
    (!usingProviderMetadata ? meta?.background || meta?.poster : undefined) ||
    info?.image ||
    route.params.poster ||
    'https://placehold.jp/24/0D0F14/F5F3EE/900x1200.png?text=AAK';
  const storyImdbId =
    info?.imdbId || (!usingProviderMetadata ? (meta as any)?.imdb_id : undefined);
  const {data: recommendations = [], isLoading: isRecommendationsLoading} =
    useRecommendations({
      enabled: Boolean(info),
      title: displayTitle,
      imdbId: storyImdbId,
      tmdbId: info?.tmdbId,
      mediaType: meta?.type || info?.type,
      genres: meta?.genres,
      cast: Array.isArray((meta as any)?.cast) ? (meta as any).cast : undefined,
      directors: Array.isArray((meta as any)?.director)
        ? (meta as any).director
        : undefined,
      year: meta?.year,
    });
  const metadataSourceLabel = localTitle
    ? undefined
    : metadataSource === 'provider'
      ? 'Provider'
      : metadataSource === 'imdb-manual'
        ? 'IMDb · Edited'
        : metadataSource === 'imdb'
          ? 'IMDb'
          : undefined;
  // Posters and small images are blurred behind the page, with the sharp
  // poster shown in the header instead of stretched across it.
  const {ready: backdropReady, posterLike: backdropPosterLike, aspectRatio: backdropAspectRatio} =
    useArtworkShape(backgroundImage);

  // Register only while this screen is focused. A hidden screen in a
  // mounted tab or stack must not swallow back presses.
  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        navigation.goBack();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => sub.remove();
    }, [navigation]),
  );

  const {colorScheme, isDark} = getThemeFromColors(colors);
  const rawDetailColors = useMemo<MaterialColors>(
    () => (imageAccent ? buildDetailPalette(colors, imageAccent, colorScheme) : colors),
    [colorScheme, colors, imageAccent],
  );
  const paletteStepMs = useAdaptivePerformanceStore(
    state => state.policy.paletteStepMs,
  );
  const detailColors = useSmoothedPalette(rawDetailColors, 1400, {
    stepMs: Math.max(88, paletteStepMs),
    paused: !screenFocused,
  });
  const seasonListPoster = useMemo(
    () => ({
      logo: displayLogo,
      poster: posterImage,
      background: backgroundImage,
    }),
    [displayLogo, posterImage, backgroundImage],
  );

  const linkList = info?.linkList;
  const filteredLinkList = useMemo(() => {
    if (!linkList) {
      return [];
    }
    const excludedQualities = settingsStorage.getExcludedQualities();
    const filtered = linkList.filter(
      (item: Link) => !isExcludedQuality(item.quality, excludedQualities),
    );
    return filtered.length > 0 ? filtered : linkList;
  }, [linkList]);

  // Promise chain instead of try/finally: React Compiler skips any component
  // that contains a finally clause.
  const handleRefresh = useCallback(() => {
    if (refreshInFlight.current) return Promise.resolve();
    refreshInFlight.current = true;
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
    const refresh = localTitle ? refetch() : Promise.race([
      refetch(),
      new Promise(resolve => setTimeout(resolve, 10000)),
    ]);
    return refresh
      .catch(cause => {
        ToastAndroid.show(cause instanceof Error ? cause.message : 'Unable to refresh this title', ToastAndroid.LONG);
      })
      .then(() => {
        refreshInFlight.current = false;
        setTimeout(() => {
          setRefreshing(false);
        }, 50);
      });
  }, [refetch, localTitle]);

  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    const nextScrim = offsetY > 12;
    if (nextScrim !== statusBarScrimRef.current) {
      statusBarScrimRef.current = nextScrim;
      setStatusBarScrimVisible(nextScrim);
    }
    const nextAtTop = offsetY <= 0;
    if (nextAtTop !== isAtTopRef.current) {
      isAtTopRef.current = nextAtTop;
      setIsAtTop(nextAtTop);
    }
    const nextBackToTop = offsetY > 340;
    if (nextBackToTop !== showBackToTopRef.current) {
      showBackToTopRef.current = nextBackToTop;
      setShowBackToTop(nextBackToTop);
    }
  }, []);

  const handleBackToTop = useCallback(() => {
    infoListRef.current?.scrollToOffset({offset: 0, animated: true});
  }, []);

  const toggleLibrary = useCallback(() => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    // With one category, save to it or remove directly. With none or several,
    // ask where to save.
    if (localTitle || !onlyCollectionId) {
      setCollectionPickerVisible(true);
      return;
    }
    if (inLibrary) {
      removeItem(route.params.link);
      return;
    }
    setItemCollections(
      {
        title: displayTitle,
        poster: posterImage,
        link: route.params.link,
        provider: providerValue,
      },
      [onlyCollectionId],
    );
  }, [
    displayTitle,
    localTitle,
    inLibrary,
    onlyCollectionId,
    posterImage,
    providerValue,
    removeItem,
    route.params.link,
    setItemCollections,
  ]);

  const handleActiveSeasonChange = useCallback(
    (_season: Link, index: number, episodes: EpisodeLink[]) => {
      setActiveSeasonIndex(index);
      setActiveSeasonEpisodes(episodes);
    },
    [],
  );

  const searchTitle = useCallback(() => {
    if (!displayTitle) {
      return;
    }
    searchNavigation.navigate('SearchStack', {
      screen: 'SearchResults',
      params: {filter: displayTitle},
    } as never);
  }, [displayTitle, searchNavigation]);

  const handleOpenRecommendation = useCallback(
    async (item: RecommendedTitleItem) => {
      if (resolvingRecId) return;
      if (!providerValue || providerValue === 'local') {
        searchNavigation.navigate('SearchStack', {
          screen: 'SearchResults',
          params: {filter: item.title},
        } as never);
        return;
      }

      setResolvingRecId(item.id);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2400);
      let exactMatchLink: string | undefined;
      let exactMatchImage: string | undefined;
      try {
        const posts = await providerManager.getSearchPosts({
          searchQuery: item.title,
          page: 1,
          providerValue,
          signal: controller.signal,
        });
        const targetKey = normalizeTitleKey(item.title);
        const exactMatch = (posts ?? []).find(
          post => normalizeTitleKey(post?.title) === targetKey && post?.link,
        );
        if (exactMatch?.link) {
          exactMatchLink = exactMatch.link;
          exactMatchImage = exactMatch.image;
        }
      } catch {
        // Fall through to multi-provider search when current provider doesn't respond in time.
      }
      clearTimeout(timeoutId);
      setResolvingRecId(null);

      if (exactMatchLink) {
        navigation.push('Info', {
          link: exactMatchLink,
          provider: providerValue,
          poster: exactMatchImage || item.poster,
        });
        return;
      }

      searchNavigation.navigate('SearchStack', {
        screen: 'SearchResults',
        params: {filter: item.title},
      } as never);
    },
    [navigation, providerValue, resolvingRecId, searchNavigation],
  );

  if (error && !info) {
    const downloads = useDownloadsStore.getState().downloads;
    const offlineDownload = findCompletedDownloadForInfo(
      downloads,
      route.params.link,
      providerValue,
    );
    const handlePlayOfflineDownload = async () => {
      if (!offlineDownload) return;
      const exists = await downloadOutputExists(offlineDownload.filePath).catch(
        () => false,
      );
      if (!exists) {
        ToastAndroid.show(
          'Downloaded file is no longer available on device',
          ToastAndroid.SHORT,
        );
        return;
      }
      const rootNav =
        navigation.getParent<NativeStackNavigationProp<RootStackParamList>>() ||
        (navigation as unknown as NativeStackNavigationProp<RootStackParamList>);
      rootNav.navigate(
        'Player',
        buildOfflinePlayerParamsForDownload(offlineDownload, downloads, {
          alwaysCast: !isTV && settingsStorage.isAlwaysCastMode(),
          fallbackPoster: route.params.poster,
          fallbackProvider: providerValue,
          fallbackInfoUrl: route.params.link,
        }),
      );
    };

    return (
      <View
        style={{
          alignItems: 'center',
          backgroundColor: colors.background,
          flex: 1,
          justifyContent: 'center',
          padding: 24,
        }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AppText
          role="headlineSmallEmphasized"
          style={{color: colors.error, textAlign: 'center'}}>
          Failed to load content
        </AppText>
        <AppText
          role="bodyMedium"
          style={{
            color: colors.onSurfaceVariant,
            marginTop: 8,
            textAlign: 'center',
          }}>
          {error.message || 'An unexpected error occurred'}
        </AppText>
        <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 22}}>
          {offlineDownload ? (
            <Button variant="filled" onPress={handlePlayOfflineDownload}>
              Play downloaded
            </Button>
          ) : null}
          <Button variant="destructive" onPress={handleRefresh}>
            Try again
          </Button>
          <Button variant="tonal" onPress={navigation.goBack}>
            Go back
          </Button>
        </View>
      </View>
    );
  }

  const isContentLoading = !info;

  return (
    <QueryErrorBoundary>
      <M3PaletteContext.Provider value={detailColors}>
        <View style={{backgroundColor: detailColors.background, flex: 1}}>
          <AmbientBackdrop
            overridePrimary={imageAccent}
            overrideSecondary={detailColors.secondary}
            paused={!screenFocused}
          />
          <StatusBarScrim
            visible={statusBarScrimVisible}
            ambientTint={imageAccent || detailColors.background}
          />
          <StatusBar
            style={
              isDark || (screenFocused && !statusBarScrimVisible)
                ? 'light'
                : 'dark'
            }
          />
          {isContentLoading ? (
            <InfoSkeleton onBack={navigation.goBack} />
          ) : (
            <TVFocusGuide autoFocus={true} trapFocusDown={true} trapFocusRight={true} style={{flex: 1}}>
            <ScreenOverlayHost>
            <FlatList
              ref={infoListRef}
              style={{backgroundColor: 'transparent'}}
              data={[]}
              keyExtractor={(_, index) => String(index)}
              renderItem={() => null}
              ListHeaderComponent={
                <>
                  <ContentOverview
                    ambientPrimary={imageAccent}
                    ambientSecondary={detailColors.secondary}
                    backgroundImage={backgroundImage}
                  backdropReady={backdropReady}
                  backdropPosterLike={backdropPosterLike}
                  headerPoster={backdropPosterLike ? backgroundImage : undefined}
                  headerPosterAspectRatio={backdropAspectRatio}
                  genres={meta?.genres}
                  inLibrary={inLibrary}
                  isLoading={isLoading && !info}
                  logo={displayLogo}
                  metadataSourceLabel={metadataSourceLabel}
                  onBack={navigation.goBack}
                  onOpenMenu={() => setMetadataMenuVisible(true)}
                  backButtonRef={backButtonRef}
                  onBackButtonLayout={registerBackFocus}
                  onOpenStory={
                    info?.tmdbId || storyImdbId
                      ? () => setStoryVisible(true)
                      : undefined
                  }
                  exploreRef={exploreRef}
                  onSearchTitle={searchTitle}
                  onToggleLibrary={toggleLibrary}
                  onToggleSynopsis={() => setReadMore(value => !value)}
                  providerName={contentProviderName}
                  rating={meta?.imdbRating || info?.rating}
                  readMore={readMore}
                  runtime={meta?.runtime}
                  synopsis={synopsis}
                  synopsisLoading={isSynopsisLoading}
                  tags={info?.tags}
                  title={displayTitle}
                  year={meta?.year}
                />
                <View
                  style={{
                    backgroundColor: 'transparent',
                    paddingHorizontal: 18,
                    paddingTop: 18,
                  }}>
                  <View
                    style={{
                      backgroundColor: 'transparent',
                      borderColor: getLiquidGlassBorderColor(isDark),
                      borderRadius: 16,
                      borderWidth: StyleSheet.hairlineWidth,
                      flexDirection: 'row',
                      marginBottom: 18,
                      overflow: 'hidden',
                      padding: 4,
                    }}>
                    <LiquidGlassBackdrop variant="card" isDark={isDark} topRimInset={14} />
                    {([
                      {
                        key: 'sources' as const,
                        label: localTitle
                          ? 'Files & Episodes'
                          : /movie/i.test(info?.type || '')
                            ? 'Sources'
                            : 'Sources & Episodes',
                      },
                      {
                        key: 'recommended' as const,
                        label:
                          recommendations.length > 0
                            ? `Recommended (${recommendations.length})`
                            : 'Recommended',
                      },
                    ] as const).map(tab => {
                      const active = activeTab === tab.key;
                      const tabStyle = {
                        alignItems: 'center' as const,
                        backgroundColor: active
                          ? detailColors.secondaryContainer
                          : 'transparent',
                        borderRadius: 12,
                        flex: 1,
                        justifyContent: 'center' as const,
                        minHeight: 40,
                        overflow: 'hidden' as const,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                      };
                      const labelEl = (
                        <AppText
                          role="labelMediumEmphasized"
                          numberOfLines={1}
                          style={{
                            color: active
                              ? detailColors.onSecondaryContainer
                              : detailColors.onSurfaceVariant,
                            fontWeight: active ? '700' : '600',
                          }}>
                          {tab.label}
                        </AppText>
                      );
                      if (isTV) {
                        return (
                          <TVFocusable
                            key={tab.key}
                            accessibilityRole="tab"
                            accessibilityState={{selected: active}}
                            borderRadius={12}
                            onPress={() => setActiveTab(tab.key)}
                            style={tabStyle}>
                            {labelEl}
                          </TVFocusable>
                        );
                      }
                      return (
                        <Pressable
                          key={tab.key}
                          accessibilityRole="tab"
                          accessibilityState={{selected: active}}
                          android_ripple={{
                            color: isDark
                              ? 'rgba(255, 255, 255, 0.12)'
                              : 'rgba(0, 0, 0, 0.08)',
                            borderless: false,
                          }}
                          onPress={() => setActiveTab(tab.key)}
                          style={tabStyle}>
                          {labelEl}
                        </Pressable>
                      );
                    })}
                  </View>

                  {activeTab === 'recommended' ? (
                    <RecommendedTab
                      items={recommendations}
                      isLoading={isRecommendationsLoading}
                      resolvingId={resolvingRecId}
                      sourceGenres={meta?.genres}
                      onPressItem={handleOpenRecommendation}
                    />
                  ) : !contentSectionReady || (isLoading && !info) ? (
                    <View style={{gap: 12}}>
                      <SkeletonLoader show height={28} width={120} />
                      <SkeletonLoader show height={72} width="100%" />
                    </View>
                  ) : localTitle ? (
                    <LocalEpisodeList title={localTitle} />
                  ) : (
                    <SeasonList
                      refreshing={refreshing}
                      refreshVersion={refreshVersion}
                      providerValue={providerValue}
                      LinkList={filteredLinkList}
                      poster={seasonListPoster}
                      type={info?.type || 'series'}
                      metaTitle={displayTitle}
                      imdbId={storyImdbId}
                      synopsis={synopsis}
                      routeParams={route.params}
                      quickDownload={info?.quickDownload}
                      onActiveSeasonChange={handleActiveSeasonChange}
                    />
                  )}
                </View>
              </>
            }
            ListFooterComponent={
              <View
                style={{
                  backgroundColor: 'transparent',
                  height: 110 + floatingTabBarInset,
                }}
              />
            }
            onScroll={handleScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                colors={[detailColors.primary]}
                progressBackgroundColor={detailColors.surfaceContainer}
                refreshing={refreshing}
                onRefresh={handleRefresh}
                enabled={isAtTop || refreshing}
              />
            }
          />
          </ScreenOverlayHost>
          </TVFocusGuide>
          )}
          <BackToTopButton
            visible={showBackToTop && !storyVisible && !metadataMenuVisible && !collectionPickerVisible}
            bottomInset={floatingTabBarInset}
            onPress={handleBackToTop}
          />
          <InfoStoryModal
            fallbackBackdrop={backgroundImage}
            fallbackOverview={synopsis}
            fallbackTitle={displayTitle}
            imdbId={storyImdbId}
            onClose={closeStory}
            tmdbId={info?.tmdbId}
            type={info?.type}
            visible={storyVisible}
          />
          <LibraryCollectionDialog
            visible={collectionPickerVisible}
            onClose={() => setCollectionPickerVisible(false)}
            item={{
              title: displayTitle,
              poster: posterImage,
              link: route.params.link,
              provider: providerValue,
            }}
          />
          {localTitle && <LocalMetadataDialog
            visible={metadataMenuVisible}
            onClose={() => setMetadataMenuVisible(false)}
            title={localTitle}
            onRescan={handleRefresh}
            rescanning={refreshing}
          />}
          {info && !localTitle && <ProviderMetadataDialog
            visible={metadataMenuVisible}
            onClose={() => setMetadataMenuVisible(false)}
            info={info}
            provider={providerValue}
            link={route.params.link}
            onSearchTitle={searchTitle}
          />}
        </View>
      </M3PaletteContext.Provider>
    </QueryErrorBoundary>
  );
}
