import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import axios from 'axios';
import {BlurView} from 'expo-blur';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Video, {ResizeMode, ViewType} from 'react-native-video';
import {WebView} from 'react-native-webview';
import {fetchStoryData} from '../lib/hooks/useTmdbStory';
import {resolveImdbMatchFromTitle} from '../lib/services/imdbSuggestions';
import {providerManager} from '../lib/services/ProviderManager';
import {isTV} from '../lib/tv';
import type {ActiveTitlePreview} from '../lib/zustand/titlePreviewStore';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {TVFocusable} from './tv';
import AppText from './ui/Text';

interface ResolvedQuickPreview {
  title: string;
  year?: string;
  rating?: string;
  runtime?: string;
  genres: string[];
  synopsis?: string;
  backdrop?: string;
  trailerUrl?: string;
  trailerThumbnail?: string;
  youtubeKey?: string;
}

const formatRuntimeMinutes = (minutes?: number): string | undefined => {
  if (!minutes || !Number.isFinite(minutes)) return undefined;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

function buildYoutubeAutoplayHtml(youtubeKey: string): string {
  const origin = 'https://vega.app';
  const src = `https://www.youtube.com/embed/${encodeURIComponent(
    youtubeKey,
  )}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&controls=1&origin=${encodeURIComponent(
    origin,
  )}`;
  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
    <style>
      html, body, iframe { width: 100%; height: 100%; margin: 0; padding: 0; border: 0; overflow: hidden; background: transparent; }
    </style>
  </head>
  <body>
    <iframe
      src="${src}"
      title="Trailer"
      onload="try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('yt-ready');}catch(e){}"
      allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen>
    </iframe>
  </body>
</html>`;
}

/**
 * Translucent blurry preview modal triggered on cover long-press across Home,
 * Search, and See All screens. Resolves & auto-plays the trailer alongside concise info.
 */
const RichTitlePreviewModal = ({
  activePreview,
  onDismiss,
}: {
  activePreview: ActiveTitlePreview;
  onDismiss: () => void;
}) => {
  const rich = activePreview.richTitle!;
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const {width: windowWidth} = useWindowDimensions();
  const [muted, setMuted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [webViewReady, setWebViewReady] = useState(false);
  const [webViewFailed, setWebViewFailed] = useState(false);
  const [details, setDetails] = useState<ResolvedQuickPreview>({
    title: rich.title,
    genres: [],
    backdrop: rich.poster,
  });

  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      stiffness: 290,
      damping: 19,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [entrance]);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    const appStateSub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') onDismiss();
    });
    return () => {
      backSub.remove();
      appStateSub.remove();
    };
  }, [onDismiss]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadPreviewDetails() {
      setLoading(true);
      setDetails({
        title: rich.title,
        genres: [],
        backdrop: rich.poster,
      });

      const providerMetaPromise =
        rich.providerValue && rich.link
          ? providerManager
              .getMetaData({
                link: rich.link,
                provider: rich.providerValue,
                signal: controller.signal,
              })
              .catch(() => null)
          : Promise.resolve(null);

      const imdbMatchPromise = resolveImdbMatchFromTitle(
        rich.title,
        '',
        controller.signal,
      ).catch(() => null);

      const [providerInfo, autoMatch] = await Promise.all([
        providerMetaPromise,
        imdbMatchPromise,
      ]);
      if (cancelled || controller.signal.aborted) return;

      const resolvedImdbId = providerInfo?.imdbId || autoMatch?.imdbId;
      const resolvedTmdbId = providerInfo?.tmdbId;
      const resolvedType = providerInfo?.type || autoMatch?.type;

      let storyData = null;
      if (resolvedImdbId || resolvedTmdbId) {
        try {
          storyData = await fetchStoryData({
            imdbId: resolvedImdbId,
            tmdbId: resolvedTmdbId,
            type: resolvedType,
            signal: controller.signal,
          });
        } catch {
          storyData = null;
        }
      }

      if (!storyData && resolvedImdbId?.startsWith('tt')) {
        const cinemetaType = /series|tv|show|mini/i.test(resolvedType || '')
          ? 'series'
          : 'movie';
        try {
          const res = await axios.get(
            `https://v3-cinemeta.strem.io/meta/${cinemetaType}/${encodeURIComponent(
              resolvedImdbId,
            )}.json`,
            {signal: controller.signal, timeout: 7000},
          );
          const meta = res.data?.meta;
          if (meta) {
            const ytId =
              meta.trailerStreams?.[0]?.ytId || meta.trailers?.[0]?.source;
            storyData = {
              title: meta.name,
              overview: meta.description,
              backdropPath: meta.background || meta.poster,
              releaseDate: meta.released || meta.releaseInfo,
              rating: meta.imdbRating ? parseFloat(String(meta.imdbRating)) : undefined,
              runtime: String(meta.runtime || '').match(/\d+/)
                ? parseInt(String(meta.runtime).match(/\d+/)![0], 10)
                : undefined,
              genres: Array.isArray(meta.genres) ? meta.genres : [],
              trailerKey: typeof ytId === 'string' ? ytId : undefined,
            };
          }
        } catch {
          // Keep partial metadata.
        }
      }

      if (cancelled || controller.signal.aborted) return;

      const rawYear =
        storyData?.releaseDate ||
        (autoMatch?.year ? String(autoMatch.year) : undefined);
      const yearMatch = rawYear ? String(rawYear).match(/\d{4}/)?.[0] : undefined;
      const numericRating =
        typeof storyData?.rating === 'number' && storyData.rating > 0
          ? storyData.rating.toFixed(1)
          : providerInfo?.rating
            ? String(providerInfo.rating)
            : undefined;
      const primaryYoutube =
        storyData?.trailerKey ||
        (storyData as any)?.trailers?.find((t: any) => t.youtubeKey)?.youtubeKey;
      const primaryMp4 = (storyData as any)?.trailerUrl;

      setDetails({
        title: storyData?.title || providerInfo?.title || rich.title,
        year: yearMatch,
        rating: numericRating,
        runtime: formatRuntimeMinutes((storyData as any)?.runtime),
        genres: Array.isArray(storyData?.genres)
          ? storyData.genres.slice(0, 3)
          : [],
        synopsis: storyData?.overview || providerInfo?.synopsis || undefined,
        backdrop:
          (storyData as any)?.backdropPath ||
          providerInfo?.image ||
          rich.poster,
        trailerUrl: primaryMp4,
        trailerThumbnail: (storyData as any)?.trailerThumbnail,
        youtubeKey: primaryYoutube,
      });
      setLoading(false);
    }

    void loadPreviewDetails();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [rich.link, rich.poster, rich.providerValue, rich.title]);

  const handleOpenDetails = useCallback(() => {
    const open = activePreview.onOpenDetails;
    onDismiss();
    open?.();
  }, [activePreview.onOpenDetails, onDismiss]);

  const cardWidth = Math.min(windowWidth - 32, 404);
  const scale = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1],
  });
  const youtubeHtml = useMemo(
    () => (details.youtubeKey ? buildYoutubeAutoplayHtml(details.youtubeKey) : ''),
    [details.youtubeKey],
  );

  useEffect(() => {
    setWebViewReady(false);
    setWebViewFailed(false);
  }, [details.youtubeKey]);

  return (
    <View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: 'center',
          backgroundColor: isDark
            ? 'rgba(7, 10, 16, 0.56)'
            : 'rgba(22, 19, 16, 0.32)',
          justifyContent: 'center',
          padding: 16,
          zIndex: 1200,
        },
      ]}>
      <BlurView
        experimentalBlurMethod="dimezisBlurView"
        blurReductionFactor={2}
        intensity={isDark ? 38 : 42}
        tint={isDark ? 'dark' : 'light'}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss preview"
        focusable={false}
        onPress={onDismiss}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View
        style={{
          backgroundColor: isDark
            ? 'rgba(18, 22, 32, 0.84)'
            : 'rgba(246, 241, 233, 0.86)',
          borderColor: isDark
            ? 'rgba(255, 255, 255, 0.24)'
            : 'rgba(255, 255, 255, 0.72)',
          borderRadius: 26,
          borderWidth: 1,
          elevation: 24,
          opacity: entrance,
          overflow: 'hidden',
          shadowColor: '#000000',
          shadowOffset: {width: 0, height: 18},
          shadowOpacity: 0.36,
          shadowRadius: 28,
          transform: [{scale}],
          width: cardWidth,
        }}>
        <BlurView
          experimentalBlurMethod="dimezisBlurView"
          blurReductionFactor={2}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
          intensity={isDark ? 80 : 84}
        />

        {/* Top 16:9 trailer / backdrop stage */}
        <View
          style={{
            aspectRatio: 16 / 9,
            backgroundColor: '#0F131C',
            overflow: 'hidden',
            position: 'relative',
            width: '100%',
          }}>
          {details.backdrop ? (
            <Image
              source={{uri: details.backdrop}}
              resizeMode="cover"
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          {details.trailerUrl ? (
            <Video
              source={{uri: details.trailerUrl}}
              viewType={ViewType.TEXTURE}
              resizeMode={ResizeMode.CONTAIN}
              repeat
              muted={muted}
              controls
              hideShutterView
              playInBackground={false}
              playWhenInactive={false}
              style={StyleSheet.absoluteFill}
            />
          ) : details.youtubeKey && !webViewFailed ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                {opacity: webViewReady ? 1 : 0},
              ]}>
              <WebView
                source={{html: youtubeHtml, baseUrl: 'https://vega.app'}}
                javaScriptEnabled
                domStorageEnabled
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                allowsFullscreenVideo={false}
                scrollEnabled={false}
                androidLayerType="hardware"
                mixedContentMode="compatibility"
                onMessage={event => {
                  if (event.nativeEvent.data === 'yt-ready') {
                    setWebViewReady(true);
                  }
                }}
                onLoadEnd={() => {
                  setWebViewReady(true);
                }}
                onError={() => setWebViewFailed(true)}
                onHttpError={() => setWebViewFailed(true)}
                style={{backgroundColor: 'transparent', flex: 1}}
              />
            </View>
          ) : (
            <LinearGradient
              colors={['rgba(15, 19, 28, 0.12)', 'rgba(15, 19, 28, 0.68)']}
              style={StyleSheet.absoluteFill}
            />
          )}

          {loading || (Boolean(details.youtubeKey) && !webViewReady && !webViewFailed) ? (
            <View
              pointerEvents="none"
              style={{
                alignItems: 'center',
                backgroundColor: 'rgba(15, 19, 28, 0.64)',
                borderRadius: 999,
                bottom: 12,
                flexDirection: 'row',
                gap: 6,
                left: 12,
                paddingHorizontal: 10,
                paddingVertical: 5,
                position: 'absolute',
              }}>
              <ActivityIndicator size="small" color="#F5F3EE" />
              <AppText role="labelSmallEmphasized" style={{color: '#F5F3EE'}}>
                Loading trailer...
              </AppText>
            </View>
          ) : null}

          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 8,
              position: 'absolute',
              right: 10,
              top: 10,
              zIndex: 10,
            }}>
            {details.trailerUrl ? (
              <TouchableOpacity
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={muted ? 'Unmute trailer' : 'Mute trailer'}
                onPress={() => setMuted(value => !value)}
                style={{
                  alignItems: 'center',
                  backgroundColor: 'rgba(15, 19, 28, 0.70)',
                  borderColor: 'rgba(255, 255, 255, 0.24)',
                  borderRadius: 18,
                  borderWidth: StyleSheet.hairlineWidth,
                  height: 34,
                  justifyContent: 'center',
                  width: 34,
                }}>
                <MaterialCommunityIcons
                  name={muted ? 'volume-off' : 'volume-high'}
                  size={17}
                  color="#F5F3EE"
                />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.78}
              accessibilityRole="button"
              accessibilityLabel="Close preview"
              onPress={onDismiss}
              style={{
                alignItems: 'center',
                backgroundColor: 'rgba(15, 19, 28, 0.70)',
                borderColor: 'rgba(255, 255, 255, 0.24)',
                borderRadius: 18,
                borderWidth: StyleSheet.hairlineWidth,
                height: 34,
                justifyContent: 'center',
                width: 34,
              }}>
              <MaterialCommunityIcons name="close" size={18} color="#F5F3EE" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Concise Light Info & Actions */}
        <View style={{gap: 10, padding: 16}}>
          <AppText
            role="titleMediumEmphasized"
            numberOfLines={2}
            style={{color: colors.onSurface}}>
            {details.title}
          </AppText>

          {(details.year || details.rating || details.runtime || details.genres.length > 0) ? (
            <View style={{alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6}}>
              {details.rating ? (
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: '#F5C518',
                    borderRadius: 999,
                    flexDirection: 'row',
                    gap: 3,
                    paddingHorizontal: 8,
                    paddingVertical: 2.5,
                  }}>
                  <MaterialCommunityIcons name="star" size={11} color="#181A1F" />
                  <AppText
                    role="labelSmallEmphasized"
                    style={{color: '#181A1F', fontSize: 10.5, fontWeight: '800'}}>
                    {details.rating}
                  </AppText>
                </View>
              ) : null}
              {[details.year, details.runtime, ...details.genres]
                .filter(Boolean)
                .map(chip => (
                  <View
                    key={String(chip)}
                    style={{
                      backgroundColor: colors.surfaceContainerHigh,
                      borderColor: colors.outlineVariant,
                      borderRadius: 999,
                      borderWidth: StyleSheet.hairlineWidth,
                      paddingHorizontal: 9,
                      paddingVertical: 2.5,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{color: colors.onSurfaceVariant, fontWeight: '600'}}>
                      {chip}
                    </AppText>
                  </View>
                ))}
            </View>
          ) : null}

          {details.synopsis ? (
            <AppText
              role="bodySmall"
              numberOfLines={3}
              style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
              {details.synopsis}
            </AppText>
          ) : null}

          <View style={{alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 4}}>
            {activePreview.onOpenDetails ? (
              <TouchableOpacity
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="View full details"
                onPress={handleOpenDetails}
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.primary,
                  borderRadius: 999,
                  flex: 1,
                  flexDirection: 'row',
                  gap: 6,
                  justifyContent: 'center',
                  paddingVertical: 11,
                }}>
                <MaterialCommunityIcons
                  name="play-circle-outline"
                  size={18}
                  color={colors.onPrimary}
                />
                <AppText
                  role="labelLargeEmphasized"
                  style={{color: colors.onPrimary, fontWeight: '700'}}>
                  View Details
                </AppText>
              </TouchableOpacity>
            ) : null}
            {details.youtubeKey && !isTV ? (
              <TouchableOpacity
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel="Open trailer on YouTube"
                onPress={() =>
                  Linking.openURL(
                    `https://www.youtube.com/watch?v=${encodeURIComponent(
                      details.youtubeKey!,
                    )}`,
                  )
                }
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.surfaceContainerHigh,
                  borderColor: colors.outlineVariant,
                  borderRadius: 999,
                  borderWidth: StyleSheet.hairlineWidth,
                  flexDirection: 'row',
                  gap: 5,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                }}>
                <MaterialCommunityIcons name="youtube" size={18} color="#FF0000" />
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSurface, fontWeight: '600'}}>
                  YouTube
                </AppText>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Animated.View>
    </View>
  );
};

export default RichTitlePreviewModal;
