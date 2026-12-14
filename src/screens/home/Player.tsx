import {topControlPillStyle} from '../../lib/player/topControlPillStyle';
import {playbackTimeline, liveTimeLabel, type LiveTimelineEvent} from '../../lib/player/liveTimeline';
import {findSavedSubtitle, savedSubtitleLabel} from '../../lib/subtitles/savedSubtitles';
import RemovableSubtitleRow from '../../components/RemovableSubtitleRow';
import {getPlaybackQuality} from '../../lib/player/playbackQuality';
import {getStreamDrm} from '../../lib/player/streamDrm';
import {localContentId} from '../../lib/localContent/library';
import useLocalContentStore from '../../lib/zustand/localContentStore';
import PlayerMoreMenu from '../../components/PlayerMoreMenu';
import {PlayerControlStyle} from '../../lib/player/controlStyle';
import {languageLabel, shortLanguageLabel} from '../../lib/player/languageLabel';
import {usePlayerControlAnimations} from '../../components/media-console/hooks/usePlayerControlAnimations';
import {isRemotePlaybackCanceled} from '../../lib/remote/remotePlaybackErrors';
import React, {useEffect, useState, useRef, useCallback, useMemo} from 'react';
import {
  Animated as NativeAnimated,
  AppState,
  NativeModules,
  DeviceEventEmitter,
  AppStateStatus,
  BackHandler,
  FlatList,
  findNodeHandle,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
  Platform,
  Modal,
  UIManager,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  ZoomIn,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../../App';
import {
  cacheStorage,
  settingsStorage,
  watchProgressStorage,
} from '../../lib/storage';
import Orientation from 'react-native-orientation-locker';
import {getDeviceOrientationGroup, getPlayerOrientation, type ManualPlayerOrientation} from '../../lib/player/playerOrientation';
import {SystemBars} from 'react-native-edge-to-edge';
import VideoPlayer from '../../components/media-console';
import {playPauseRef} from '../../components/media-console/components/PlayPause/PlayPause';
import {Back} from '../../components/media-console/components/Back';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  VideoRef,
  SelectedVideoTrackType,
  ResizeMode,
  SelectedTrackType,
  BufferingStrategyType,
} from 'react-native-video';
import useContentStore from '../../lib/zustand/contentStore';
import GoogleCast, {
  useCastDevice,
  useRemoteMediaClient,
} from 'react-native-google-cast';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {FlashList} from '@shopify/flash-list';
import SearchSubtitles from '../../components/SearchSubtitles';
import {
  isLocalPath,
  getCompletedDownloadPathSync,
  useStream,
  useVideoSettings,
} from '../../lib/hooks/useStream';
import {useStreamTrackSelections} from '../../lib/hooks/useStreamTrackSelections';
import {useStreamResumePosition} from '../../lib/hooks/useStreamResumePosition';
import {getNextEpisode, isWatched} from '../../lib/player/upNext';
import {
  usePlayerProgress,
  usePlayerSettings,
} from '../../lib/hooks/usePlayerSettings';
import * as NavigationBar from 'expo-navigation-bar';
import {StatusBar} from 'react-native';
import {torrentManager} from '../../lib/torrentManager';
import {releaseTorrent} from '../../lib/torrentOwnership';
import {splitStreamTags} from '../../lib/streamTags';
import {
  isDummyTorrentLink,
  isTorrentStream,
  pickVideoFileIndex,
  resolveTorrentStream,
} from '../../lib/torrentStream';
import {syncFromSharedFolder} from '../../lib/sync/syncService';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors, isColorDark} from '../../theme/tokens';
import {BlurView} from 'expo-blur';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import TVFocusPressable from '../../components/tv/TVFocusPressable';
import useContinueWatchingStore from '../../lib/zustand/continueWatchingStore';
import useLocalVideoStore from '../../lib/zustand/localVideoStore';
import useDownloadsStore, {
  type DownloadItem,
} from '../../lib/zustand/downloadsStore';
import {RemotePlayerScreen} from '../../components/remote-player';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {vegaCastService} from '../../lib/remote/vegaCastService';
import {remoteDeliveryService} from '../../lib/remote/remoteDeliveryService';
import {
  RemoteAudioTrack,
  RemoteDevice,
  RemoteServer,
  RemoteSubtitleTrack,
} from '../../lib/remote/types';
import {
  getEpisodeIdentity,
  getLocalVideoAssociationKey,
} from '../../lib/utils/episodeIdentity';
import {takePersistableUriPermission} from '../../lib/uriPermission';
import PlayerTitleLoader from '../../components/player/PlayerTitleLoader';
import {normalizeCinemetaType} from '../../lib/hooks/useContentInfo';
import {cleanTitleForImdbLookup} from '../../lib/services/imdbSuggestions';
import PlayerMenuRow from '../../components/PlayerMenuRow';
import PlayerDelayControl from '../../components/PlayerDelayControl';
import PlayerSpeedControl from '../../components/PlayerSpeedControl';
import PlayerSleepControl from '../../components/PlayerSleepControl';
import PlayerSourceMenu from '../../components/PlayerSourceMenu';
import PlayerControlBar, {PlayerBottomControlBar, PlayerControl} from '../../components/PlayerControlBar';
import HdrBadge from '../../components/media-console/components/HdrBadge';
import PlayerControlEditor from '../../components/PlayerControlEditor';
import {SubtitleQuickStyle} from '../../components/PlayerSubtitleStyleEditor';
import {
  getTopControlLimit,
  MAX_TOP_CONTROLS,
  normalizePlayerControlLayout,
  PlayerControlLayout,
  PlayerControlId,
} from '../../lib/player/controlLayout';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from '../../components/ui/LiquidGlassBackdrop';
import {extractImageAccent} from '../../lib/imageAccent';
import {mixHex} from '../../theme/seeds';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {syncParallelStreaming} from '../../lib/parallelStreaming';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {EpisodeLink, SkipInterval, Stream} from '../../lib/providers/types';
import {getValidImageUri} from '../../components/EpisodeRowContent';
import {Feather} from '@expo/vector-icons';
import {isTV, usePlayerTVControls} from '../../lib/tv';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import AutoNextOverlay from '../../components/AutoNextOverlay';
import {
  AUTO_NEXT_COUNTDOWN_SECONDS,
  isSeekAwayFromEnd,
  shouldAutoPlayNext,
} from '../../lib/player/autoNext';
import {useSleepTimer} from '../../lib/hooks/useSleepTimer';
import {useNextEpisodePrefetch} from '../../lib/hooks/useNextEpisodePrefetch';

import {
  NO_PLAYBACK_RETRY,
  isContainerParsingError,
  isNetworkPlaybackError,
  formatPlaybackErrorDetails,
  decidePlaybackError,
  getReloadStartMs,
  markPlaybackLoaded,
  type PlaybackErrorDetails,
} from '../../lib/player/playbackErrorRetry';
import PlayerErrorOverlay from '../../components/player/PlayerErrorOverlay';

type Props = NativeStackScreenProps<RootStackParamList, 'Player'>;

const readCachedProgress = (link?: string) => {
  if (!link) {
    return {position: 0, duration: 0};
  }
  const progress = watchProgressStorage.getProgress(link);
  return {
    position: progress?.position || 0,
    duration: progress?.duration || 0,
  };
};

const getCachedSkips = (keys: (string | undefined)[]): SkipInterval[] => {
  for (const key of keys) {
    if (!key) continue;
    try {
      const cached = cacheStorage.getString(`skips_${key}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
  }
  return [];
};

const cacheSkips = (keys: (string | undefined)[], skips: SkipInterval[]) => {
  if (!skips || skips.length === 0) return;
  const serialized = JSON.stringify(skips);
  for (const key of keys) {
    if (!key) continue;
    try {
      cacheStorage.setString(`skips_${key}`, serialized);
    } catch {}
  }
};

// Download that holds the file or source of the playing episode, if any.
const findDownloadForEpisode = (
  downloads: Record<string, DownloadItem>,
  activeEpisode: any,
  selectedStream: any,
): DownloadItem | undefined =>
  Object.values(downloads).find(
    d =>
      (activeEpisode?.id && d.id === activeEpisode.id) ||
      (activeEpisode?.link &&
        (d.filePath === activeEpisode.link ||
          d.url === activeEpisode.link ||
          d.sourceLink === activeEpisode.link)) ||
      (activeEpisode?.sourceLink &&
        (d.sourceLink === activeEpisode.sourceLink ||
          d.url === activeEpisode.sourceLink ||
          d.filePath === activeEpisode.sourceLink)) ||
      (selectedStream?.link &&
        (d.filePath === selectedStream.link || d.url === selectedStream.link)),
  );

// Everything the screen renders from the playback position: the active skip
// interval and whether the "Next" button shows (past 80% of the video).
const getPlaybackRenderKey = (
  time: number,
  skips: SkipInterval[],
  duration: number,
) => {
  const skipIndex = skips.findIndex(s => time >= s.from && time < s.to);
  const nearEnd = duration > 0 && time / duration > 0.8;
  return `${skipIndex}:${nearEnd}`;
};

const getResumePosition = (position: number, duration: number) => {
  if (!Number.isFinite(position) || position <= 5) {
    return 0;
  }

  // Completed episodes (including the 1/1 and legacy 10000/1 "watched"

  if (isWatched(position, duration)) {
    return 0;
  }

  return position;
};

const formatTVTimelineTime = (time: number): string => {
  if (!Number.isFinite(time) || time < 0) return '00:00';
  const seconds = Math.floor(time);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const minuteText = minutes.toString().padStart(2, '0');
  const secondText = remainder.toString().padStart(2, '0');
  return hours > 0
    ? `${hours}:${minuteText}:${secondText}`
    : `${minuteText}:${secondText}`;
};

const BOTTOM_CONTROL_ICON_COLOR = 'rgba(255,255,255,0.6)';
const EditControlsButton = isTV ? TVFocusPressable : TouchableOpacity;
/** "#RGB" / "#RRGGBB" / "#AARRGGBB" to Android "#AARRGGBB" with the given alpha. */
const withAlpha = (hex: string, opacity: number) => {
  let rgb = hex.replace('#', '');
  if (rgb.length === 3)
    rgb = rgb
      .split('')
      .map(c => c + c)
      .join('');
  if (rgb.length === 8) rgb = rgb.slice(2);
  if (!/^[0-9a-f]{6}$/i.test(rgb) || opacity >= 1) return hex;
  const alpha = Math.round(Math.max(0, opacity) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${alpha}${rgb}`;
};

const readSubtitleStyle = () => ({
  fontSize: settingsStorage.getSubtitleFontSize() ?? 16,
  opacity: settingsStorage.getSubtitleOpacity() ?? 1,
  paddingBottom: settingsStorage.getSubtitleBottomPadding() ?? 10,
  textColor: withAlpha(
    settingsStorage.getSubtitleTextColor(),
    settingsStorage.getSubtitleTextOpacity(),
  ),
  fontFamily: settingsStorage.getSubtitleFontFamily(),
  edgeType: settingsStorage.getSubtitleEdgeType(),
  edgeColor: withAlpha(
    settingsStorage.getSubtitleEdgeColor(),
    settingsStorage.getSubtitleTextOpacity(),
  ),
  outlineWidth: settingsStorage.getSubtitleOutlineWidth() ?? 2,
  subtitlesFollowVideo: false,
});


type QualityIconName = '8k' | '4k' | '2k' | 'hd' | 'sd' | 'video-settings';

const getQualityIconName = (
  height?: number | string,
  fallbackQuality?: string,
): QualityIconName => {
  const normalizedFallback = fallbackQuality?.trim().toLowerCase() || '';
  const parsedHeight =
    Number(height) || Number(normalizedFallback.match(/\d+/)?.[0]);

  if (parsedHeight >= 3000 || /(?:8k|4320)/.test(normalizedFallback)) {
    return '8k';
  }
  if (parsedHeight >= 1500 || /(?:4k|2160)/.test(normalizedFallback)) {
    return '4k';
  }
  if (parsedHeight >= 1200 || normalizedFallback.includes('1440')) {
    return '2k';
  }
  if (parsedHeight >= 500 || /(?:1080|720|\bhd\b)/.test(normalizedFallback)) {
    return 'hd';
  }
  if (
    parsedHeight > 0 ||
    /(?:480|360|240|144|\bsd\b)/.test(normalizedFallback)
  ) {
    return 'sd';
  }

  return 'video-settings';
};

// URL of the phone's torrent stream server, which only listens on loopback.
const TORRENT_STREAM_URL = /^http:\/\/127\.0\.0\.1:\d+\/stream\//i;

const isCastableStreamUrl = (streamUrl: string, streamType?: string) => {
  // The delivery server relays the torrent stream to the receiver.
  if (TORRENT_STREAM_URL.test(streamUrl)) {
    return true;
  }
  if (streamType === 'torrent') {
    return false;
  }
  // Downloaded files are served to the receiver by the phone's delivery server.
  if (/^(content|file):\/\//i.test(streamUrl) || streamUrl.startsWith('/')) {
    return true;
  }
  if (!/^https?:\/\//i.test(streamUrl)) {
    return false;
  }

  try {
    const hostname = new URL(streamUrl).hostname.toLowerCase();
    return !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(hostname);
  } catch {
    return false;
  }
};

function PlayerViewport({children}: {
  portrait: boolean;
  children: React.ReactNode;
}) {
  return (
    <View className="bg-black flex-1">
      <View className="flex-1 relative">{children}</View>
    </View>
  );
}

const goFullScreen = () => {
  SystemBars.setHidden(true);
  if (Platform.OS === 'android') {
    // Sticky-immersive behavior is handled by the system under edge-to-edge;
    NavigationBar.setVisibilityAsync('hidden').catch(() => {
      // Activity teardown can race this request during a dev reload or Back.
    });
    StatusBar.setHidden(true, 'slide');
  }
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PlayerSettingsLayer = ({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) => {
  if (isTV) {
    return (
      <Modal
        transparent={true}
        visible={true}
        animationType="fade"
        statusBarTranslucent={true}
        navigationBarTranslucent={true}
        onRequestClose={onClose}>
        {children}
      </Modal>
    );
  }
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(180)}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 50,
        elevation: 50,
      }}>
      {children}
    </Animated.View>
  );
};

const exitFullScreen = () => {
  SystemBars.setHidden(false);
  if (Platform.OS === 'android') {
    // Show the navigation bar
    NavigationBar.setVisibilityAsync('visible').catch(() => {
      // The activity may already be gone when exiting the player.
    });
    StatusBar.setHidden(false, 'slide');
  }
};

const applyFullscreenMode = (isFullScreenEnabled: boolean) => {
  if (isFullScreenEnabled) {
    goFullScreen();
    return;
  }

  exitFullScreen();
};

const reapplyFullscreenMode = (
  isFullScreenEnabled: boolean,
  stillFullscreen: () => boolean = () => true,
) => {
  applyFullscreenMode(isFullScreenEnabled);

  if (Platform.OS === 'android' && isFullScreenEnabled) {
    setTimeout(() => {
      // The remote screen may have taken over during the delay.
      if (stillFullscreen()) applyFullscreenMode(true);
    }, 150);
  }
};

type SidebarEpisodeRowProps = {
  episode: EpisodeLink;
  index: number;
  title: string;
  description?: string;
  imageUri?: string;
  isActive: boolean;
  isFocusable: boolean;
  primaryColor: string;
  isLight?: boolean;
  progressRatio?: number;
  onSelect: () => void;
};

const SidebarEpisodeRow = React.memo<SidebarEpisodeRowProps>(
  ({
    index,
    title,
    description,
    imageUri,
    isActive,
    isFocusable,
    primaryColor,
    isLight = false,
    progressRatio = 0,
    onSelect,
  }) => {
    const [imageFailed, setImageFailed] = useState(false);
    const [tvFocused, setTvFocused] = useState(false);
    const focusBorderColor = useTVFocusBorderColor(primaryColor);

    useEffect(() => {
      setImageFailed(false);
    }, [imageUri]);

    const titleInk = isLight ? '#1D1B18' : '#F5F3EE';
    const mutedInk = isLight ? 'rgba(29, 27, 24, 0.62)' : 'rgba(245, 243, 238, 0.60)';
    const thumbPlaceholderBg = isLight ? '#DDD5C7' : '#181E2C';
    const rowIdleBg = isLight ? 'rgba(255, 255, 255, 0.56)' : 'rgba(255, 255, 255, 0.04)';
    const rowActiveBg = isLight ? 'rgba(29, 27, 24, 0.09)' : 'rgba(255, 255, 255, 0.12)';
    const rowFocusedBg = isLight ? 'rgba(29, 27, 24, 0.14)' : 'rgba(255, 255, 255, 0.16)';
    const rowBorder = isLight ? 'rgba(29, 27, 24, 0.10)' : 'rgba(245, 243, 238, 0.10)';
    const clampedProgress = Math.max(0, Math.min(1, progressRatio));
    const badgeTextColor = isColorDark(primaryColor) ? '#F5F3EE' : '#1D1B18';

    const content = (
      <>
        {/* Thumbnail */}
        <View
          style={{
            width: 88,
            height: 54,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: thumbPlaceholderBg,
            justifyContent: 'center',
            alignItems: 'center',
            marginRight: 11,
            position: 'relative',
          }}>
          {imageUri && !imageFailed ? (
            <Image
              source={{uri: imageUri}}
              style={{width: '100%', height: '100%'}}
              resizeMode="cover"
              resizeMethod="resize"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={{alignItems: 'center', justifyContent: 'center'}}>
              <MaterialCommunityIcons
                name={isActive ? 'play-circle' : 'movie-outline'}
                size={20}
                color={isActive ? primaryColor : mutedInk}
              />
              <Text
                style={{
                  color: isActive ? primaryColor : mutedInk,
                  fontSize: 10,
                  fontWeight: '700',
                  marginTop: 2,
                }}>
                EP {index + 1}
              </Text>
            </View>
          )}
          {isActive && Boolean(imageUri && !imageFailed) && (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(9, 12, 18, 0.52)',
                justifyContent: 'center',
                alignItems: 'center',
              }}>
              <MaterialCommunityIcons
                name="play-circle"
                size={24}
                color={primaryColor}
              />
            </View>
          )}
          {clampedProgress > 0.02 && (
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: 3,
                backgroundColor: 'rgba(0, 0, 0, 0.45)',
              }}>
              <View
                style={{
                  height: '100%',
                  width: `${Math.round(clampedProgress * 100)}%`,
                  backgroundColor: primaryColor,
                }}
              />
            </View>
          )}
        </View>
        <View style={{flex: 1, justifyContent: 'center'}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: description ? 3 : 0}}>
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                fontSize: 13.5,
                fontWeight: isActive ? '700' : '600',
                color: isActive ? primaryColor : titleInk,
              }}>
              {title}
            </Text>
            {isActive && (
              <View
                style={{
                  backgroundColor: primaryColor,
                  borderRadius: 999,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                }}>
                <Text
                  style={{
                    color: badgeTextColor,
                    fontSize: 9.5,
                    fontWeight: '700',
                    letterSpacing: 0.3,
                  }}>
                  Playing
                </Text>
              </View>
            )}
          </View>
          {Boolean(description) && (
            <Text
              numberOfLines={2}
              style={{
                fontSize: 11,
                color: mutedInk,
                lineHeight: 15,
              }}>
              {description}
            </Text>
          )}
        </View>
      </>
    );

    if (!isTV) {
      return (
        <TouchableOpacity
          activeOpacity={0.72}
          onPress={onSelect}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 9,
            marginVertical: 4,
            borderRadius: 14,
            backgroundColor: isActive ? rowActiveBg : rowIdleBg,
            borderWidth: 1,
            borderColor: isActive ? primaryColor : rowBorder,
          }}>
          {content}
        </TouchableOpacity>
      );
    }

    return (
      <Pressable
        accessibilityRole="button"
        focusable={isFocusable}
        isTVSelectable={isFocusable}
        hasTVPreferredFocus={isFocusable && isActive}
        onFocus={() => setTvFocused(true)}
        onBlur={() => setTvFocused(false)}
        onPress={onSelect}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 9,
          marginVertical: 4,
          borderRadius: 14,
          backgroundColor: tvFocused
            ? rowFocusedBg
            : isActive
              ? rowActiveBg
              : rowIdleBg,
          // Fixed width so focus does not shift the row content.
          borderWidth: 2.5,
          borderColor: tvFocused
            ? focusBorderColor
            : isActive
              ? primaryColor
              : rowBorder,
        }}>
        {content}
      </Pressable>
    );
  },
);

const Player = ({route}: Props): React.JSX.Element => {
  const [syncReady, setSyncReady] = useState(false);

  useEffect(() => {
    if (route.params.localContent || !settingsStorage.isSyncEnabled()) {
      setSyncReady(true);
      return;
    }
    let mounted = true;
    syncFromSharedFolder()
      .catch(error => console.warn('[VegaSync] Player sync failed:', error))
      .finally(() => {
        if (mounted) {
          setSyncReady(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, [route.params.localContent]);

  const colors = useM3Colors();
  const primary = colors.primary;
  const {isDark} = getThemeFromColors(colors);
  const playerIsLight = !isDark;
  const settingsDelayPalette = useMemo(
    () =>
      isDark
        ? {
            text: '#F5F3EE',
            muted: 'rgba(245, 243, 238, 0.64)',
            surface: 'rgba(255, 255, 255, 0.06)',
            border: 'rgba(245, 243, 238, 0.14)',
            button: 'rgba(255, 255, 255, 0.10)',
            buttonPressed: 'rgba(255, 255, 255, 0.18)',
          }
        : {
            text: '#1D1B18',
            muted: 'rgba(29, 27, 24, 0.64)',
            surface: 'rgba(29, 27, 24, 0.05)',
            border: 'rgba(29, 27, 24, 0.12)',
            button: 'rgba(29, 27, 24, 0.08)',
            buttonPressed: 'rgba(29, 27, 24, 0.16)',
          },
    [isDark],
  );
  const dynamicInfoAccentEnabled = settingsStorage.isDynamicInfoAccentEnabled();
  const hourglassArtwork =
    route.params?.poster?.background || route.params?.poster?.poster;
  const resolvedImdb = useMemo(() => {
    const directLogo = route.params?.poster?.logo;
    const directId = route.params?.imdbId;
    const directTitle = route.params?.imdbTitle;
    if (directLogo) {
      return {
        logo: directLogo,
        title: directTitle || route.params?.primaryTitle,
      };
    }
    const cinemetaType = normalizeCinemetaType(route.params?.type);
    const readMetaById = (id?: string) => {
      if (!id) return undefined;
      try {
        const raw =
          cacheStorage.getString(`enhancedMeta:${cinemetaType}:${id}`) ||
          cacheStorage.getString(id);
        return raw ? (JSON.parse(raw) as {logo?: string; name?: string}) : undefined;
      } catch {
        return undefined;
      }
    };
    let candidateId = directId;
    if (!candidateId && route.params?.infoUrl && route.params?.providerValue) {
      try {
        const rawInfo = cacheStorage.getString(
          `contentInfo:${route.params.providerValue}:${route.params.infoUrl}`,
        );
        const parsedInfo = rawInfo ? JSON.parse(rawInfo) : undefined;
        if (parsedInfo?.imdbId) candidateId = parsedInfo.imdbId;
      } catch {}
    }
    if (!candidateId && route.params?.primaryTitle) {
      try {
        const cleanTitle = cleanTitleForImdbLookup(route.params.primaryTitle).query;
        if (cleanTitle) {
          const rawAuto = cacheStorage.getString(
            `imdbAutoMatch:${cinemetaType}:${cleanTitle.toLowerCase()}`,
          );
          const parsedAuto = rawAuto ? JSON.parse(rawAuto) : undefined;
          if (parsedAuto?.imdbId) candidateId = parsedAuto.imdbId;
        }
      } catch {}
    }
    const cachedMeta = readMetaById(candidateId);
    const titleFromImdb =
      directTitle ||
      cachedMeta?.name ||
      (candidateId ? route.params?.primaryTitle : undefined);
    return {
      logo: cachedMeta?.logo,
      title: titleFromImdb,
    };
  }, [
    route.params?.imdbId,
    route.params?.imdbTitle,
    route.params?.infoUrl,
    route.params?.poster?.logo,
    route.params?.primaryTitle,
    route.params?.providerValue,
    route.params?.type,
  ]);
  const [hourglassSandColor, setHourglassSandColor] = useState(primary);

  useEffect(() => {
    let active = true;
    if (!dynamicInfoAccentEnabled || !hourglassArtwork) {
      setHourglassSandColor(primary);
      return () => {
        active = false;
      };
    }

    extractImageAccent(
      hourglassArtwork,
      `detail-poster-accent-v1:${hourglassArtwork}`,
    ).then(accent => {
      if (active) {
        setHourglassSandColor(
          accent ? mixHex(accent, '#FFFFFF', 0.72) : primary,
        );
      }
    });

    return () => {
      active = false;
    };
  }, [dynamicInfoAccentEnabled, hourglassArtwork, primary]);
  const provider = useContentStore(state => state.provider);
  const navigation = useNavigation();
  const upsertContinueWatching = useContinueWatchingStore(
    state => state.upsertItem,
  );
  const recordLivePlayback = useContinueWatchingStore(state => state.recordLivePlayback);
  const updateContinueWatchingProgress = useContinueWatchingStore(
    state => state.updateProgress,
  );
  const finishContinueWatchingEpisode = useContinueWatchingStore(
    state => state.finishEpisode,
  );
  const setLocalVideoAssociation = useLocalVideoStore(
    state => state.setLocalVideo,
  );
  const clearLocalVideoAssociation = useLocalVideoStore(
    state => state.clearLocalVideo,
  );

  // Player ref
  const playerRef = useRef<VideoRef>(null as unknown as VideoRef);
  const remoteMediaClient = useRemoteMediaClient({
    ignoreSessionUpdatesInBackground: true,
  });
  // The cast button opens the remote screen before any device is connected.
  const [castRequested, setCastRequested] = useState(false);
  const [localPlaybackOverride, setLocalPlaybackOverride] = useState(false);
  const forceLocalPlayback =
    localPlaybackOverride ||
    (Boolean((route.params as any)?.forceLocal) && !castRequested);
  const connectedRemoteDeviceSnapshot = useRemoteStore(
    state => state.connectedDevice,
  );
  const castDevice = useCastDevice({ignoreSessionUpdatesInBackground: true});
  const hasSetInitialAudioRef = useRef(false);
  const hasSetInitialTextRef = useRef(false);
  const videoLoadedRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const loadedCastMediaRef = useRef('');
  const loadingCastMediaRef = useRef('');
  const remoteCastPositionRef = useRef(0);
  const wasCastingRef = useRef(false);
  const appliedPersistedLocalVideoRef = useRef(false);
  // Episode watched here whose Continue Watching entry moved on to the next.
  const upNextFromRef = useRef('');

  // Custom hooks for player settings
  const {
    showControls,
    setShowControls,
    showSettings,
    setShowSettings,
    activeTab,
    setActiveTab,
    resizeMode,
    playbackRate,
    selectPlaybackRate,
    isPlayerLocked,
    showUnlockButton,
    toastMessage,
    showToast,
    setToast,
    isTextVisible,
    isFullScreen,
    // setIsFullScreen,
    handleResizeMode,
    togglePlayerLock,
    handleLockedScreenTap,
    unlockButtonTimerRef,
  } = usePlayerSettings();

  // Shared values for animations
  const loadingOpacity = useSharedValue(1);
  const loadingScale = useSharedValue(1);
  const lockButtonTranslateY = useSharedValue(-150);
  const lockButtonOpacity = useSharedValue(0);
  const textVisibility = useSharedValue(0);
  const speedIconOpacity = useSharedValue(1);
  const {
    topStyle: controlsTopStyle,
    bottomStyle: controlsStyle,
    opacityStyle: controlsOpacityStyle,
    animations: sharedControlAnimations,
  } = usePlayerControlAnimations(showControls, 350);
  const useSharedControlAnimations = useCallback(
    () => sharedControlAnimations,
    [sharedControlAnimations],
  );
  const toastOpacity = useSharedValue(0);
  const sidebarTranslateX = useSharedValue(400);
  const sidebarBackdropOpacity = useSharedValue(0);

  const [showEpisodeSidebar, setShowEpisodeSidebar] = useState(false);
  const episodeListRef = useRef<FlatList>(null);
  const hasMultipleEpisodes = useMemo(
    () =>
      Array.isArray(route.params?.episodeList) &&
      route.params.episodeList.length > 1 &&
      route.params?.type !== 'movie',
    [route.params?.episodeList, route.params?.type],
  );

  const loadingContainerStyle = useAnimatedStyle(() => ({
    opacity: loadingOpacity.value,
    transform: [{scale: loadingScale.value}],
  }));

  const lockButtonStyle = useAnimatedStyle(() => ({
    transform: [{translateY: lockButtonTranslateY.value}],
    opacity: lockButtonOpacity.value,
  }));

  const toastStyle = useAnimatedStyle(() => ({
    opacity: toastOpacity.value,
  }));

  const sidebarDrawerStyle = useAnimatedStyle(() => ({
    transform: [{translateX: sidebarTranslateX.value}],
  }));

  const sidebarBackdropStyle = useAnimatedStyle(() => ({
    opacity: sidebarBackdropOpacity.value,
  }));

  // Active episode state
  const [activeEpisode, setActiveEpisode] = useState(
    route.params?.episodeList?.[route.params.linkIndex],
  );

  // Search subtitles state
  const [searchQuery, setSearchQuery] = useState('');

  const continueWatchingId = route.params.infoUrl || activeEpisode?.link;
  const activeEpisodeKey = useMemo(
    () =>
      getLocalVideoAssociationKey({
        episode: activeEpisode,
        provider: route.params.providerValue || provider.value,
        infoUrl: continueWatchingId,
      }),
    [
      activeEpisode,
      continueWatchingId,
      provider.value,
      route.params.providerValue,
    ],
  );
  const localVideoForEpisode = useLocalVideoStore(state =>
    activeEpisodeKey ? state.associations[activeEpisodeKey] : undefined,
  );

  // Per-episode choice made on the "play a local file?" prompt.
  //  - pending: waiting for the user, nothing is fetched yet
  //  - local:   a device file is (or will be) playing, online streams stay
  //             unloaded until the Server tab or an error needs them
  //  - online:  stream list is fetched from the provider as before
  const [localDecisions, setLocalDecisions] = useState<
    Record<string, 'local' | 'online'>
  >({});
  const skipLocalPrompt = useMemo(
    () =>
      isTV ||
      Boolean(route.params.externalVideo) ||
      Boolean(route.params.initialStream) ||
      !settingsStorage.isAskLocalFileFirst() ||
      (!forceLocalPlayback &&
        (Boolean(connectedRemoteDeviceSnapshot) ||
          Boolean(remoteMediaClient) ||
          Boolean((route.params as any)?.alwaysCast) ||
          settingsStorage.isAlwaysCastMode())) ||
      Boolean(getCompletedDownloadPathSync(activeEpisode, route.params)),
    [
      activeEpisode,
      connectedRemoteDeviceSnapshot,
      forceLocalPlayback,
      remoteMediaClient,
      route.params,
    ],
  );
  const localDecision: 'pending' | 'local' | 'online' =
    (activeEpisodeKey ? localDecisions[activeEpisodeKey] : undefined) ??
    (localVideoForEpisode?.uri
      ? 'local'
      : skipLocalPrompt || !activeEpisodeKey
        ? 'online'
        : 'pending');
  const localDecisionRef = useRef(localDecision);
  localDecisionRef.current = localDecision;
  const activeEpisodeKeyRef = useRef(activeEpisodeKey);
  activeEpisodeKeyRef.current = activeEpisodeKey;
  const markStreamsOnline = useCallback(() => {
    const key = activeEpisodeKeyRef.current;
    if (key) {
      setLocalDecisions(prev =>
        prev[key] === 'online' ? prev : {...prev, [key]: 'online'},
      );
    }
  }, []);

  // Custom hooks for stream management
  const [loadedLocalEpisodeKey, setLoadedLocalEpisodeKey] = useState<string>();
  const connectedRemoteDevice = useRemoteStore(state => state.connectedDevice);
  const {
    streamData,
    selectedStream,
    setSelectedStream,
    externalSubs,
    savedSubtitles,
    saveSubtitle,
    removeSavedSubtitle,
    isLoading: streamLoading,
    error: streamError,
    refreshLinks,
    switchToNextStream,
  } = useStream({
    activeEpisode,
    routeParams: route.params,
    provider: provider.value,
    enabled: !route.params.localContent && localDecision === 'online',
    // Let the local loading overlay clear before provider work starts.
    // Receivers need online sources without loading a local player first.
    localPlaybackReady:
      loadedLocalEpisodeKey === activeEpisodeKey ||
      (!isTV &&
        !forceLocalPlayback &&
        (Boolean(remoteMediaClient) ||
          Boolean(connectedRemoteDevice) ||
          castRequested ||
          Boolean((route.params as any)?.alwaysCast) ||
          settingsStorage.isAlwaysCastMode())),
  });

  // Custom hooks for video settings
  const {
    audioTracks,
    textTracks,
    videoTracks,
    loadedVideoSize,
    selectedAudioTrackIndex,
    selectedTextTrackIndex,
    selectedQualityIndex,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
    setSelectedQualityIndex,
    setTextTracks,
    processAudioTracks,
    processVideoTracks,
    handleVideoLoad,
    resetVideoTracks,
  } = useVideoSettings();
  const isFullScreenRef = useRef(isFullScreen);
  const playerFocusedRef = useRef(false);
  const syncedContinueWatching = useContinueWatchingStore(state =>
    state.items.find(item => item.id === continueWatchingId),
  );
  const syncedEpisodeMatches =
    Boolean(syncedContinueWatching) &&
    getEpisodeIdentity(syncedContinueWatching?.episode) ===
      getEpisodeIdentity(activeEpisode);
  const syncedPosition = syncedEpisodeMatches
    ? syncedContinueWatching?.position || 0
    : 0;
  const syncedDuration = syncedEpisodeMatches
    ? syncedContinueWatching?.duration || 0
    : 0;
  const syncedUpdatedAt = syncedEpisodeMatches
    ? syncedContinueWatching?.updatedAt || 0
    : 0;

  useEffect(() => {
    if (
      route.params.localContent ||
      !syncReady ||
      !continueWatchingId ||
      !route.params.infoUrl ||
      !route.params.primaryTitle ||
      !route.params.providerValue ||
      !activeEpisode?.link ||
      // Seeding it again would move the entry back to the watched episode.
      upNextFromRef.current === getEpisodeIdentity(activeEpisode)
    ) {
      return;
    }
    const cachedProgress = readCachedProgress(activeEpisode.link);
    const position = syncedEpisodeMatches
      ? syncedPosition
      : cachedProgress.position;
    const duration = syncedEpisodeMatches
      ? syncedDuration
      : cachedProgress.duration;
    upsertContinueWatching({
      id: continueWatchingId,
      title: route.params.primaryTitle,
      episodeTitle: activeEpisode.title || route.params.secondaryTitle,
      seasonTitle: route.params.secondaryTitle,
      episode: activeEpisode,
      type: route.params.type,
      poster: route.params.poster?.poster,
      background: route.params.poster?.background,
      providerValue: route.params.providerValue,
      infoUrl: route.params.infoUrl,
      position,
      duration,
      updatedAt: syncedUpdatedAt || (position > 0 ? Date.now() : 0),
    });
  }, [
    activeEpisode,
    continueWatchingId,
    route.params.infoUrl,
    route.params.localContent,
    route.params.poster?.background,
    route.params.poster?.poster,
    route.params.primaryTitle,
    route.params.providerValue,
    route.params.secondaryTitle,
    route.params.type,
    syncReady,
    syncedDuration,
    syncedEpisodeMatches,
    syncedPosition,
    syncedUpdatedAt,
    upsertContinueWatching,
  ]);

  const saveContinueWatchingProgress = useCallback(
    (position: number, duration: number) => {
      if (route.params.localContent) {
        const id = localContentId(route.params.infoUrl || '');
        if (id && activeEpisode?.link) useLocalContentStore.getState().savePlayback(id, activeEpisode.link, position, duration);
        return;
      }
      if (!route.params.localContent && continueWatchingId) {
        updateContinueWatchingProgress(
          continueWatchingId,
          position,
          duration,
          activeEpisode,
        );
        // Up next: once watched, the entry moves on to the next episode.
        if (activeEpisode && isWatched(position, duration)) {
          const next = getNextEpisode(route.params.episodeList, activeEpisode);
          if (
            finishContinueWatchingEpisode(
              continueWatchingId,
              activeEpisode,
              next,
              readCachedProgress(next?.link),
            )
          ) {
            upNextFromRef.current = getEpisodeIdentity(activeEpisode);
          }
        }
      }
    },
    [
      activeEpisode,
      continueWatchingId,
      finishContinueWatchingEpisode,
      route.params.episodeList,
      route.params.localContent,
      route.params.infoUrl,
      updateContinueWatchingProgress,
    ],
  );

  // currentPlaybackTime is render state. The video reports progress every
  // second, but this screen is large, so the state only changes when a value
  // rendered from it changes (skip button, Next button) or while the TV
  // timeline is visible. playbackTimeRef always holds the latest position.
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState(0);
  const playbackTimeRef = useRef(0);
  const playbackRenderKeyRef = useRef('');
  const combinedSkipsRef = useRef<SkipInterval[]>([]);
  const liveTimelineRef = useRef(false);
  useEffect(() => {
    playbackTimeRef.current = 0;
    playbackRenderKeyRef.current = '';
    setCurrentPlaybackTime(0);
  }, [activeEpisodeKey]);
  const [settingsCloseFocused, setSettingsCloseFocused] = useState(false);
  const timelineRef = useRef<View>(null);
  const [timelineFocusHandle, setTimelineFocusHandle] = useState<number | null>(
    null,
  );
  const playPauseTVRef = useRef<View>(null);
  const [playPauseTVHandle, setPlayPauseTVHandle] = useState<number | null>(
    null,
  );
  const videoSurfaceTVRef = useRef<View>(null);
  const [topControlTVHandle, setTopControlTVHandle] = useState<number | null>(null);
  const [bottomControlTVHandle, setBottomControlTVHandle] = useState<number | null>(null);
  const preferredMenuRowRef = useRef<View>(null);
  const [editingControls, setEditingControls] = useState(false);
  const [showMoreControls, setShowMoreControls] = useState(false);
  const nativeVideoViewRef = useRef<View>(null);
  const [hdrWidth, setHdrWidth] = useState(0);
  const [liveBadgeWidth, setLiveBadgeWidth] = useState(0);
  const [decoderMode, setDecoderMode] = useState<'hardware' | 'software'>('hardware');
  const decoderModeRef = useRef<'hardware' | 'software'>(decoderMode);
  decoderModeRef.current = decoderMode;
  const [playbackError, setPlaybackError] = useState<
    (PlaybackErrorDetails & {exhaustedServers?: boolean}) | null
  >(null);
  const decoderRestartRef = useRef(false);
  const decoderSwitchBusyRef = useRef(false);
  const manualDecoderModeRef = useRef<'hardware' | 'software' | null>(null);
  useEffect(() => {
    manualDecoderModeRef.current = null;
    setPlaybackError(null);
  }, [selectedStream?.link, activeEpisodeKey]);
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener(
      'VegaVideoDecoderFallback',
      (event: {viewTags?: number[]; mode?: string}) => {
        const tag = findNodeHandle(nativeVideoViewRef.current);
        if (tag && event.viewTags?.includes(tag)) {
          decoderRestartRef.current = true;
          setPlaybackError(null);
          if (event.mode === 'software' || event.mode === 'hardware') {
            setDecoderMode(event.mode);
          }
          if (manualDecoderModeRef.current) {
            setToast('Decoder failed. Using the fallback decoder.', 2500);
            manualDecoderModeRef.current = null;
          } else if (event.mode === 'software') {
            setToast('Hardware decoder failed. Switched to FFmpeg SW decoder.', 2500);
          }
        }
      },
    );
    return () => listener.remove();
  }, [setToast]);

  const refreshDecoderStatus = useCallback(() => {
    const tag = findNodeHandle(nativeVideoViewRef.current);
    if (tag && NativeModules.VideoDecoder) NativeModules.VideoDecoder.getStatus(tag).then((status: {mode?: string} | null) => {
      if (status?.mode === 'software' || status?.mode === 'hardware') {
        setDecoderMode(status.mode);
        if (manualDecoderModeRef.current && status.mode !== manualDecoderModeRef.current) {
          setToast('Selected decoder unavailable. Using the fallback decoder.', 2500);
          manualDecoderModeRef.current = null;
        }
      }
    }).catch(() => {});
  }, [setToast]);
  const [controlStyle, setControlStyle] = useState(() => settingsStorage.getPlayerControlStyle());
  const [ambientConfig, setAmbientConfig] = useState(() => ({
    enabled: settingsStorage.isAmbientVideoEnabled(),
    intensity: settingsStorage.getAmbientIntensity(),
    spread: settingsStorage.getAmbientSpread(),
    responseMs: settingsStorage.getAmbientResponseMs(),
  }));
  const [editorControls, setEditorControls] = useState<PlayerControl[]>([]);
  const toolbarControlsRef = useRef<PlayerControl[]>([]);
  const [controlLayout, setControlLayout] = useState(() =>
    settingsStorage.getPlayerControlLayout(),
  );
  const [hiddenControls, setHiddenControls] = useState(() => settingsStorage.getHiddenPlayerControls());
  useFocusEffect(useCallback(() => {
    setHiddenControls(settingsStorage.getHiddenPlayerControls());
    setControlStyle(settingsStorage.getPlayerControlStyle());
    setControlLayout(settingsStorage.getPlayerControlLayout());
    setAmbientConfig({
      enabled: settingsStorage.isAmbientVideoEnabled(),
      intensity: settingsStorage.getAmbientIntensity(),
      spread: settingsStorage.getAmbientSpread(),
      responseMs: settingsStorage.getAmbientResponseMs(),
    });
  }, []));
  const playerInsets = useSafeAreaInsets();
  const {width: playerWidth, height: playerHeight} = useWindowDimensions();
  const playerIsPortrait = !isTV && playerHeight > playerWidth;
  const [autoRotate, setAutoRotate] = useState(() => settingsStorage.isPlayerAutoRotateEnabled());
  const [manualOrientation, setManualOrientation] = useState<ManualPlayerOrientation | null>(() =>
    autoRotate ? null : settingsStorage.getPlayerManualOrientation(),
  );
  const [portraitToolbarTop, setPortraitToolbarTop] = useState(80);
  const measurePortraitHeader = useCallback((event: LayoutChangeEvent) => {
    const {y, height} = event.nativeEvent.layout;
    setPortraitToolbarTop(Math.ceil(y + height + 8));
  }, []);
  useEffect(() => {
    setPortraitToolbarTop(Math.max(72, Math.ceil(playerInsets.top + 52)));
  }, [playerIsPortrait, playerInsets.top]);
  useFocusEffect(useCallback(() => {
    const enabled = settingsStorage.isPlayerAutoRotateEnabled();
    setAutoRotate(enabled);
    setManualOrientation(enabled ? null : settingsStorage.getPlayerManualOrientation());
  }, []));
  const fittedControlLayout = useMemo(
    () => normalizePlayerControlLayout(
      controlLayout,
      playerIsPortrait
        ? MAX_TOP_CONTROLS
        : getTopControlLimit(playerWidth / controlStyle.scale),
    ),
    [controlLayout, playerIsPortrait, playerWidth, controlStyle.scale],
  );


  useEffect(() => {
    if (!isTV || !showSettings || editingControls) return;
    const timer = setTimeout(() => {
      const handle = findNodeHandle(preferredMenuRowRef.current);
      if (handle)
        UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
    }, 400);
    return () => clearTimeout(timer);
  }, [
    showSettings,
    editingControls,
    activeTab,
    audioTracks.length,
    textTracks.length,
    videoTracks.length,
  ]);

  useEffect(() => {
    if (
      !isTV ||
      showControls ||
      showSettings ||
      showEpisodeSidebar ||
      editingControls ||
      streamLoading ||
      isPlayerLocked
    )
      return;
    const timer = setTimeout(() => {
      const handle = findNodeHandle(videoSurfaceTVRef.current);
      if (handle)
        UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
    }, 100);
    return () => clearTimeout(timer);
  }, [
    showControls,
    showSettings,
    editingControls,
    showEpisodeSidebar,
    streamLoading,
    isPlayerLocked,
  ]);

  const [playbackWindow, setPlaybackWindow] = useState(() => playbackTimeline({}));
  const playbackWindowRef = useRef(playbackWindow);
  playbackWindowRef.current = playbackWindow;
  useEffect(() => {
    const next = playbackTimeline({});
    playbackWindowRef.current = next;
    setPlaybackWindow(next);
  }, [selectedStream?.link]);

  const {videoPositionRef, handleProgress, flushProgress, hasProgressRef} =
    usePlayerProgress({
      activeEpisode,
      onProgressSaved: saveContinueWatchingProgress,
    });

  const [isPaused, setIsPaused] = useState(false);
  const [autoNextVisible, setAutoNextVisible] = useState(false);
  const showSleepTimer = !hiddenControls.includes('sleep');
  const {
    sleepTimer,
    sleepMinutesLeft,
    selectSleepOption,
    adjustSleepMinutes,
    checkSleepTimer,
    consumeEpisodeEnd,
  } = useSleepTimer(reason => {
    if (reason === 'deadline') {
      setAutoNextVisible(false);
      if (isCasting) remotePlaybackManager.pause().catch(() => {});
      else if (isTV) setIsPaused(true);
      else playerRef.current?.pause();
    }
    setToast(
      reason === 'episode'
        ? 'Sleep timer: stopped at end of episode'
        : 'Sleep timer: playback paused',
      3000,
    );
  });
  const handleTogglePlayPause = useCallback(() => {
    if (isTV) {
      setIsPaused(prev => !prev);
      return;
    }
    if (playPauseRef.current?.props?.onPress) {
      playPauseRef.current.props.onPress();
    } else {
      setIsPaused(prev => !prev);
    }
  }, []);

  const handleSeekNotification = useCallback(
    (text: string) => setToast(text, 1500),
    [setToast],
  );

  const {
    getTVFocusProps,
    showTVControls,
    scrubPosition,
    confirmScrub,
    cancelScrub,
    hideTVControls,
  } = usePlayerTVControls({
    playerRef,
    videoPositionRef,
    timelineRef: playbackWindowRef,
    showSettings,
    setShowSettings,
    showControls,
    setShowControls,
    showEpisodeSidebar,
    setShowEpisodeSidebar,
    primaryColor: primary,
    onTogglePlayPause: handleTogglePlayPause,
    onSeekNotification: handleSeekNotification,
    remoteSuspended: autoNextVisible || editingControls || showMoreControls,
  });

  const [showTimeRemaining, setShowTimeRemaining] = useState<boolean>(() =>
    settingsStorage.isShowTimeRemaining(),
  );

  const handleTimelinePress = useCallback(() => {
    if (scrubPosition !== null) {
      confirmScrub();
    } else if (playbackWindowRef.current.isLive) {
      if (playbackWindowRef.current.canSeek) {
        playerRef.current?.seek(playbackWindowRef.current.liveEdge);
        setIsPaused(false);
      }
    } else {
      setShowTimeRemaining(prev => {
        const next = !prev;
        settingsStorage.setShowTimeRemaining(next);
        return next;
      });
    }
  }, [scrubPosition, confirmScrub]);

  const currentEpisodeIndex = useMemo(() => {
    if (!route.params?.episodeList?.length || !activeEpisode) return -1;
    return route.params.episodeList.findIndex(
      ep =>
        (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
        (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
        (activeEpisode?.sourceLink &&
          ep?.sourceLink &&
          activeEpisode.sourceLink === ep.sourceLink) ||
        activeEpisode === ep,
    );
  }, [activeEpisode, route.params?.episodeList]);

  const hasNextEpisode = useMemo(() => {
    return (
      currentEpisodeIndex >= 0 &&
      currentEpisodeIndex < (route.params?.episodeList?.length || 0) - 1
    );
  }, [currentEpisodeIndex, route.params?.episodeList]);

  const prefetchNextEpisode = useNextEpisodePrefetch({
    activeEpisode,
    nextEpisode: hasNextEpisode
      ? route.params.episodeList[currentEpisodeIndex + 1]
      : undefined,
    routeParams: route.params,
    provider: provider.value,
    enabled: localDecision === 'online',
  });

  const handleProgressWithTime = useCallback(
    (e: {currentTime: number; seekableDuration: number} & LiveTimelineEvent) => {
      const next = playbackTimeline(e, e.seekableDuration);
      playbackWindowRef.current = next;
      setPlaybackWindow(previous => previous.isLive === next.isLive && previous.canSeek === next.canSeek && previous.duration === next.duration && previous.liveEdge === next.liveEdge ? previous : next);
      if (next.isLive) {
        // Live window positions are not resumable episode progress.
        if (!isPaused && !route.params.localContent && continueWatchingId && activeEpisode) {
          recordLivePlayback(continueWatchingId, activeEpisode);
        }
        videoPositionRef.current = {position: e.currentTime, duration: next.duration};
        playbackTimeRef.current = e.currentTime;
        setCurrentPlaybackTime(e.currentTime);
        checkSleepTimer();
        return;
      }
      handleProgress(e);
      checkSleepTimer();
      prefetchNextEpisode(e.currentTime, e.seekableDuration);
      playbackTimeRef.current = e.currentTime;
      if (liveTimelineRef.current) {
        setCurrentPlaybackTime(e.currentTime);
        return;
      }
      const renderKey = getPlaybackRenderKey(
        e.currentTime,
        combinedSkipsRef.current,
        videoPositionRef.current.duration,
      );
      if (renderKey !== playbackRenderKeyRef.current) {
        playbackRenderKeyRef.current = renderKey;
        setCurrentPlaybackTime(e.currentTime);
      }
    },
    [handleProgress, videoPositionRef, checkSleepTimer, prefetchNextEpisode, isPaused,
      route.params.localContent, continueWatchingId, activeEpisode, recordLivePlayback],
  );

  // The TV timeline shows the running time, so it needs every progress tick.
  useEffect(() => {
    liveTimelineRef.current = isTV && showControls;
    if (liveTimelineRef.current) {
      setCurrentPlaybackTime(playbackTimeRef.current);
    }
  }, [showControls]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') flushProgress();
    });
    return () => subscription.remove();
  }, [flushProgress]);

  // Select only the matching download's skip list. Subscribing to all
  // downloads re-rendered the player on every download progress update.
  const matchedDownloadSkip = useDownloadsStore(
    state =>
      findDownloadForEpisode(state.downloads, activeEpisode, selectedStream)
        ?.skip,
  );

  // Combined skip intervals from episode, direct links, stream, downloads, and cache
  const combinedSkips: SkipInterval[] = useMemo(() => {
    const list: SkipInterval[] = [];
    const addSkips = (items?: SkipInterval[]) => {
      if (!items || !Array.isArray(items)) return;
      for (const item of items) {
        if (
          item &&
          typeof item.from === 'number' &&
          typeof item.to === 'number' &&
          item.to > item.from &&
          item.from >= 0
        ) {
          const exists = list.some(
            s =>
              Math.abs(s.from - item.from) < 1 && Math.abs(s.to - item.to) < 1,
          );
          if (!exists) {
            list.push({
              title: item.title || 'Intro',
              from: item.from,
              to: item.to,
            });
          }
        }
      }
    };

    addSkips(activeEpisode?.skip);
    addSkips((activeEpisode as any)?.skips);
    addSkips(selectedStream?.skip);
    addSkips((selectedStream as any)?.skips);

    const rawLinkList = (route.params as any)?.linkList;
    if (Array.isArray(rawLinkList)) {
      for (const linkGroup of rawLinkList) {
        if (Array.isArray(linkGroup?.directLinks)) {
          const match = linkGroup.directLinks.find(
            (d: any) => d?.link === activeEpisode?.link,
          );
          if (match) {
            addSkips(match.skip);
          }
        }
      }
    }

    // Check downloadsStore for matching download item with skip intervals
    if (matchedDownloadSkip) {
      addSkips(matchedDownloadSkip);
    }

    // Check cacheStorage if no skips found yet
    if (list.length === 0) {
      const episodeKey = getEpisodeIdentity(activeEpisode);
      const cached = getCachedSkips([
        activeEpisode?.link,
        activeEpisode?.sourceLink,
        activeEpisodeKey,
        episodeKey ? `${continueWatchingId}:${episodeKey}` : undefined,
      ]);
      addSkips(cached);
    }

    const sorted = list.sort((a, b) => a.from - b.from);
    return sorted;
  }, [
    activeEpisode,
    activeEpisodeKey,
    continueWatchingId,
    matchedDownloadSkip,
    selectedStream,
    (route.params as any)?.linkList,
  ]);

  useEffect(() => {
    if (combinedSkips.length === 0) return;
    return scheduleWhenIdle(() => {
      const episodeKey = getEpisodeIdentity(activeEpisode);
      cacheSkips(
        [
          activeEpisode?.link,
          activeEpisode?.sourceLink,
          activeEpisodeKey,
          episodeKey ? `${continueWatchingId}:${episodeKey}` : undefined,
        ],
        combinedSkips,
      );
    });
  }, [activeEpisode, activeEpisodeKey, combinedSkips, continueWatchingId]);

  // New skip intervals change what the current position renders.
  useEffect(() => {
    combinedSkipsRef.current = combinedSkips;
    playbackRenderKeyRef.current = getPlaybackRenderKey(
      playbackTimeRef.current,
      combinedSkips,
      videoPositionRef.current.duration,
    );
    setCurrentPlaybackTime(playbackTimeRef.current);
  }, [combinedSkips, videoPositionRef]);

  // Currently active skip interval based on playback position
  const activeSkip = useMemo(() => {
    if (!combinedSkips || combinedSkips.length === 0) return null;
    return (
      combinedSkips.find(
        s => currentPlaybackTime >= s.from && currentPlaybackTime < s.to,
      ) || null
    );
  }, [combinedSkips, currentPlaybackTime]);

  const handleSkip = useCallback(() => {
    if (!activeSkip) return;
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    playerRef.current?.seek(activeSkip.to);
    playbackTimeRef.current = activeSkip.to;
    setCurrentPlaybackTime(activeSkip.to);
  }, [activeSkip]);

  const handleRemoteSkip = useCallback((seconds: number) => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    remotePlaybackManager.seek(seconds).catch(() => {});
  }, []);

  // Memoized values
  const enableSwipeGesture = useMemo(
    () => settingsStorage.isSwipeGestureEnabled(),
    [],
  );
  const forwardBufferMB = useMemo(
    () => settingsStorage.getForwardBufferMB(),
    [],
  );
  // Sent again before the video loads, in case the setting changed since startup.
  useMemo(() => syncParallelStreaming(), []);
  const backBufferMB = useMemo(() => settingsStorage.getBackBufferMB(), []);
  const fullMovieBuffer = useMemo(
    () => settingsStorage.isFullMovieBufferEnabled(),
    [],
  );
  const preBufferLimitMB = useMemo(
    () => settingsStorage.getPreBufferLimitMB(),
    [],
  );
  const effectiveBufferLimitBytes = useMemo(
    () => settingsStorage.getEffectiveBufferLimitBytes(),
    [],
  );
  useEffect(() => {
    remoteDeliveryService.setPreBufferPolicy(effectiveBufferLimitBytes);
  }, [effectiveBufferLimitBytes]);
  const showMediaControls = useMemo(
    () => settingsStorage.showMediaControls(),
    [],
  );

  // Memoized watched duration
  const watchedDuration = useMemo(() => {
    if (syncedEpisodeMatches) {
      return getResumePosition(syncedPosition, syncedDuration);
    }
    const cachedProgress = readCachedProgress(activeEpisode?.link);
    return getResumePosition(cachedProgress.position, cachedProgress.duration);
  }, [
    activeEpisode?.link,
    syncedDuration,
    syncedEpisodeMatches,
    syncedPosition,
  ]);

  useEffect(() => {
    hasSetInitialAudioRef.current = false;
    hasSetInitialTextRef.current = false;
    resumeAppliedRef.current = false;
    decoderRestartRef.current = false;
    videoLoadedRef.current = false;
    appliedPersistedLocalVideoRef.current = false;
    remoteCastPositionRef.current = 0;
    upNextFromRef.current = '';
    autoMinimizedCastRef.current = false;
  }, [activeEpisode?.id, activeEpisode?.link, activeEpisode?.sourceLink]);

  // Auto-resume a remembered local video file for this episode (e.g. when
  // opening this title again from Continue Watching) instead of forcing the
  // user to pick the file again. Only applied once per episode so it never
  // fights a manual server switch made later in the same session. Looked up
  // directly by the current episode's identity, so it can never carry over
  // a different episode's file.
  useEffect(() => {
    if (appliedPersistedLocalVideoRef.current) {
      return;
    }
    if (!localVideoForEpisode?.uri) {
      return;
    }
    appliedPersistedLocalVideoRef.current = true;
    setSelectedStream({
      server: 'Local Video',
      link: localVideoForEpisode.uri,
      type: 'local',
    });
  }, [localVideoForEpisode, setSelectedStream]);

  useEffect(() => {
    if (
      videoLoadedRef.current &&
      !resumeAppliedRef.current &&
      watchedDuration > 5 &&
      videoPositionRef.current.position < 5
    ) {
      playerRef.current?.seek(watchedDuration);
      resumeAppliedRef.current = true;
    }
  }, [videoPositionRef, watchedDuration]);

  // A server switch continues from the live position, not the saved one.
  const {getStartPosition, markStreamLoaded, keepPosition} =
    useStreamResumePosition({
      episodeKey: getEpisodeIdentity(activeEpisode),
      stream: selectedStream,
      savedPosition: watchedDuration,
      videoPositionRef,
    });

  // Selected tracks, reset to the defaults whenever the stream changes
  const {
    selectedAudioTrack,
    setSelectedAudioTrack,
    selectedTextTrack,
    setSelectedTextTrack,
    selectedVideoTrack,
    setSelectedVideoTrack,
  } = useStreamTrackSelections(selectedStream);

  // Sync fixes for the current video. Each source can be off by a different
  // amount, so both reset when the stream changes.
  const [subtitleStyle, setSubtitleStyle] = useState(readSubtitleStyle);
  const [bottomControlHeight, setBottomControlHeight] = useState(44);
  useFocusEffect(useCallback(() => {
    const nextStyle = readSubtitleStyle();
    setSubtitleStyle(previous =>
      JSON.stringify(previous) === JSON.stringify(nextStyle) ? previous : nextStyle,
    );
  }, []));
  const [subtitleDelayMs, setSubtitleDelayMs] = useState(0);
  const [audioDelayMs, setAudioDelayMs] = useState(0);
  useEffect(() => {
    setSubtitleDelayMs(0);
    setAudioDelayMs(0);
  }, [selectedStream.link]);

  const [processedStreamUrl, setProcessedStreamUrl] = useState<string>(() =>
    isTorrentStream(selectedStream) ? '' : selectedStream.link,
  );
  // Resume point handed to the player with a torrent source, fixed per stream so
  // progress updates never reload it. Starting there skips buffering the opening
  // seconds, which on a torrent means downloading pieces that are then skipped.
  const [torrentStartMs, setTorrentStartMs] = useState<number | undefined>();
  const [localBufferSessionId, setLocalBufferSessionId] = useState<string | null>(
    null,
  );
  const [localPlayableUri, setLocalPlayableUri] = useState<string>('');
  const [localBufferedFraction, setLocalBufferedFraction] = useState<number>(0);
  const localBufferSessionRef = useRef<string | null>(null);
  const autoMinimizedCastRef = useRef(false);
  const activeCastDeviceType =
    connectedRemoteDevice?.type || (remoteMediaClient ? 'cast' : undefined);
  const isVegaCastTarget = activeCastDeviceType === 'vega-cast';
  const isClearKeyNonDashStream = Boolean(
    selectedStream?.drm?.type === 'clearkey' &&
      selectedStream.drm.clearKeys &&
      selectedStream?.type?.toLowerCase() !== 'mpd' &&
      selectedStream?.type?.toLowerCase() !== 'dash' &&
      !/\.mpd(?:[?#]|$)/i.test(selectedStream?.link || ''),
  );
  const isDrmUnsupportedOnTarget = Boolean(
    selectedStream?.drm && !isVegaCastTarget && !isClearKeyNonDashStream,
  );
  const canCastStream = useMemo(
    () =>
      !Platform.isTV &&
      !isDrmUnsupportedOnTarget &&
      isCastableStreamUrl(processedStreamUrl, selectedStream?.type),
    [processedStreamUrl, selectedStream?.type, isDrmUnsupportedOnTarget],
  );
  const isLocalOrDownloadedStream = useMemo(
    () =>
      selectedStream?.type === 'local' ||
      selectedStream?.server === 'Downloaded' ||
      Boolean(selectedStream?.link && isLocalPath(selectedStream.link)),
    [selectedStream?.link, selectedStream?.server, selectedStream?.type],
  );
  const isRemoteActive =
    !Platform.isTV &&
    !isDrmUnsupportedOnTarget &&
    !forceLocalPlayback &&
    (Boolean(remoteMediaClient) ||
      Boolean(connectedRemoteDevice) ||
      castRequested ||
      Boolean((route.params as any)?.alwaysCast) ||
      settingsStorage.isAlwaysCastMode());
  const isCasting =
    !Platform.isTV &&
    !isDrmUnsupportedOnTarget &&
    (Boolean(remoteMediaClient) || isRemoteActive);
  useEffect(() => {
    if (
      !Platform.isTV &&
      selectedStream?.drm &&
      isDrmUnsupportedOnTarget &&
      (Boolean(connectedRemoteDevice) || Boolean(remoteMediaClient) || castRequested)
    ) {
      setToast(
        'This DRM-protected live/channel requires AAK Cast on Android TV to cast — playing on phone',
        3500,
      );
    }
  }, [
    castRequested,
    connectedRemoteDevice,
    isDrmUnsupportedOnTarget,
    remoteMediaClient,
    selectedStream?.drm,
    setToast,
  ]);
  const isRemoteActiveRef = useRef(isRemoteActive);
  isRemoteActiveRef.current = isRemoteActive;

  const screenOrientation = getPlayerOrientation({
    isTV,
    remote: isRemoteActive,
    autoRotate,
    manual: manualOrientation,
  });
  useFocusEffect(useCallback(() => {
    navigation.setOptions({
      orientation: screenOrientation,
      statusBarHidden: !isRemoteActive,
      navigationBarHidden: !isRemoteActive,
      autoHideHomeIndicator: !isRemoteActive,
    });
  }, [isRemoteActive, navigation, screenOrientation]));

  useFocusEffect(useCallback(() => {
    if (isTV || isRemoteActive || !autoRotate) return;

    let active = true;
    let previous: ManualPlayerOrientation | null = null;
    const onDeviceOrientation = (orientation: string) => {
      const next = getDeviceOrientationGroup(orientation);
      if (!next) return;
      // Auto-rotate resumes when the device is physically turned after a manual rotation.
      if (previous && previous !== next) setManualOrientation(null);
      previous = next;
    };
    Orientation.addDeviceOrientationListener(onDeviceOrientation);
    Orientation.getDeviceOrientation(orientation => {
      if (active && previous === null) onDeviceOrientation(orientation);
    });
    return () => {
      active = false;
      Orientation.removeDeviceOrientationListener(onDeviceOrientation);
    };
  }, [autoRotate, isRemoteActive]));

  const [isResolvingStream, setIsResolvingStream] = useState(false);
  const progressIntervalRef = useRef<any>(null);
  const [torrentState, setTorrentState] = useState<string>('');
  const [torrentDownloaded, setTorrentDownloaded] = useState<number>(0);
  const [torrentDownloadSpeed, setTorrentDownloadSpeed] = useState<number>(0);
  const findVideoFileIndex = async (infoHash: string): Promise<number> =>
    pickVideoFileIndex(await torrentManager.getFiles(infoHash));

  const activeTorrentRef = useRef<string | null>(null);

  // Download progress for the cast screen, which has no torrent overlay.
  const torrentCastDetail = useMemo(() => {
    const isTorrent =
      selectedStream?.type === 'torrent' ||
      Boolean(selectedStream?.link?.startsWith('magnet:'));
    if (!isTorrent || !torrentState) return null;
    if (torrentState === 'Fetching Metadata...')
      return 'Fetching torrent info…';
    if (torrentState === 'seeding' || torrentState === 'finished') {
      // Without full download, 'finished' only means the buffer is filled.
      return settingsStorage.isTorrentFullDownload()
        ? 'Torrent fully downloaded'
        : `${torrentDownloaded.toFixed(1)} MB downloaded · buffer full`;
    }
    const speed =
      torrentDownloadSpeed > 0
        ? ` · ${(torrentDownloadSpeed / 1024 / 1024).toFixed(1)} MB/s`
        : '';
    return `${torrentDownloaded.toFixed(1)} MB downloaded${speed}`;
  }, [
    selectedStream?.link,
    selectedStream?.type,
    torrentDownloaded,
    torrentDownloadSpeed,
    torrentState,
  ]);

  const torrentHeaderStatus =
    selectedStream?.type === 'torrent' && !streamLoading &&
    torrentState !== 'seeding' && torrentState !== 'finished'
      ? torrentState === 'Fetching Metadata...'
        ? 'Fetching Metadata'
        : [
            torrentDownloaded > 0 ? `${torrentDownloaded.toFixed(1)} MB` : '',
            torrentDownloadSpeed > 0
              ? `${(torrentDownloadSpeed / 1024 / 1024).toFixed(1)} MB/s`
              : '',
          ].filter(Boolean).join(' @ ')
      : undefined;

  // Handle torrent proxy resolution
  useEffect(() => {
    let isMounted = true;

    const cleanupPreviousTorrent = async () => {
      const prevHash = activeTorrentRef.current;
      if (prevHash) {
        activeTorrentRef.current = null;
        try {
          await releaseTorrent(prevHash);
        } catch {}
      }
      const prevLocalId = localBufferSessionRef.current;
      if (prevLocalId) {
        localBufferSessionRef.current = null;
        setLocalBufferSessionId(null);
        setLocalPlayableUri('');
        setLocalBufferedFraction(0);
        remoteDeliveryService.cleanupSession(prevLocalId).catch(() => {});
      }
    };

    const resolveStream = async () => {
      if (!selectedStream?.link) {
        setProcessedStreamUrl('');
        setLocalPlayableUri('');
        setLocalBufferSessionId(null);
        setLocalBufferedFraction(0);
        setIsResolvingStream(false);
        return;
      }

      setProcessedStreamUrl('');
      setLocalPlayableUri('');
      setLocalBufferSessionId(null);
      setLocalBufferedFraction(0);
      setTorrentStartMs(undefined);
      setIsResolvingStream(true);

      if (isTorrentStream(selectedStream)) {
        try {
          if (isDummyTorrentLink(selectedStream.link)) {
            console.warn(
              'Ignoring empty or dummy torrent hash:',
              selectedStream.link,
            );
            if (!switchToNextStream()) {
              setIsResolvingStream(false);
              ToastAndroid.show('Failed to load torrent', ToastAndroid.SHORT);
            }
            return;
          }
          console.log('Adding torrent link:', selectedStream.link);
          setTorrentState('Fetching Metadata...');
          setTorrentDownloaded(0);
          setTorrentDownloadSpeed(0);
          const effectiveTorrentFull =
            fullMovieBuffer || settingsStorage.isTorrentFullDownload();
          const resolved = await resolveTorrentStream(selectedStream.link, {
            addTorrent: link => torrentManager.addTorrent(link),
            deleteTorrent: hash => releaseTorrent(hash),
            findVideoFileIndex,
            prepareVideoFile: (hash, fileIndex) =>
              torrentManager.prepareVideoFile(
                hash,
                fileIndex,
                getStartPosition() > 0,
                effectiveTorrentFull,
              ),
            getStreamUrl: (hash, fileIndex) =>
              torrentManager.getStreamUrl(hash, fileIndex),
            onAdded: infoHash => {
              activeTorrentRef.current = infoHash;
              NativeModules.TorrentModule?.setTorrentBufferPolicy?.(
                infoHash,
                effectiveTorrentFull,
                preBufferLimitMB,
              );

              if (progressIntervalRef.current) {
                clearInterval(progressIntervalRef.current);
              }
              progressIntervalRef.current = setInterval(async () => {
                if (AppState.currentState !== 'active') return;
                try {
                  const stats = await torrentManager.getStats(infoHash);
                  if (!isMounted) return;
                  const nextState = stats.state || '';
                  const nextDownloaded =
                    Math.round(((stats.totalDone || 0) / 1024 / 1024) * 10) / 10;
                  const nextSpeed = stats.downloadRate || 0;
                  setTorrentState(prev => (prev === nextState ? prev : nextState));
                  setTorrentDownloaded(prev =>
                    prev === nextDownloaded ? prev : nextDownloaded,
                  );
                  setTorrentDownloadSpeed(prev =>
                    prev === nextSpeed ? prev : nextSpeed,
                  );
                  if (
                    (nextState === 'seeding' || nextState === 'finished') &&
                    progressIntervalRef.current
                  ) {
                    clearInterval(progressIntervalRef.current);
                    progressIntervalRef.current = null;
                  }
                } catch {}
              }, 2000);
            },
            isCancelled: () => !isMounted,
          });

          if (resolved) {
            const {streamUrl, preparation} = resolved;
            console.log('Torrent stream URL:', streamUrl);
            setTorrentStartMs(
              getStartPosition() > 5
                ? Math.floor(getStartPosition() * 1000)
                : undefined,
            );
            setProcessedStreamUrl(streamUrl);
            setIsResolvingStream(false);
            await preparation;
          }
        } catch (error) {
          console.error('Failed to start torrent stream:', error);
          if (isMounted) {
            setIsResolvingStream(false);
            if (!switchToNextStream()) {
              ToastAndroid.show('Failed to load torrent', ToastAndroid.SHORT);
            }
          }
        }
      } else {
        const urlLower = selectedStream.link.toLowerCase();
        const streamTypeLower = String(selectedStream?.type || '').toLowerCase();
        const isHttpUrl = /^https?:\/\//i.test(selectedStream.link);
        const isLoopbackUrl =
          /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(
            selectedStream.link,
          );
        const isDash =
          streamTypeLower === 'mpd' || /\.mpd(?:[?#]|$)/i.test(urlLower);
        const isLiveCandidate =
          Boolean((selectedStream as any)?.isLive) ||
          ['live', 'iptv', 'ts'].includes(streamTypeLower);
        const isLocalFileUrl = /^(file:|content:|\/)/i.test(
          selectedStream.link,
        );
        const shouldPreBufferLocal =
          Platform.OS === 'android' &&
          effectiveBufferLimitBytes >= 0 &&
          isHttpUrl &&
          !isLoopbackUrl &&
          !isLocalFileUrl &&
          !selectedStream?.drm &&
          !isDash &&
          !isLiveCandidate &&
          !settingsStorage.getParallelStreaming() &&
          !isRemoteActiveRef.current;

        if (shouldPreBufferLocal) {
          const localSessionId = `localbuf_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}`;
          const mimeType =
            streamTypeLower === 'm3u8' ||
            streamTypeLower === 'hls' ||
            /\.m3u8(?:[?#]|$)/i.test(urlLower)
              ? 'application/x-mpegurl'
              : streamTypeLower === 'webm' || /\.webm(?:[?#]|$)/i.test(urlLower)
                ? 'video/webm'
                : 'video/mp4';
          const prepared = await remoteDeliveryService
            .prepareLocalBuffer({
              sessionId: localSessionId,
              sourceUrl: selectedStream.link,
              headers: selectedStream.headers,
              mimeType,
              preBufferLimitBytes: effectiveBufferLimitBytes,
            })
            .catch(() => null);
          if (!isMounted) {
            if (prepared?.sessionId) {
              remoteDeliveryService
                .cleanupSession(prepared.sessionId)
                .catch(() => {});
            }
            return;
          }
          if (prepared?.streamUrl) {
            localBufferSessionRef.current = prepared.sessionId;
            setLocalBufferSessionId(prepared.sessionId);
            setLocalPlayableUri(prepared.streamUrl);
          }
        }
        setProcessedStreamUrl(selectedStream.link);
        setIsResolvingStream(false);
      }
    };

    cleanupPreviousTorrent().then(() => {
      if (isMounted) resolveStream();
    });

    return () => {
      isMounted = false;
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      const hash = activeTorrentRef.current;
      if (hash) {
        activeTorrentRef.current = null;
        // A cast session or a download may still need this torrent.
        releaseTorrent(hash).catch(e => {
          console.warn('Failed to delete active torrent on unmount', e);
        });
      }
      const prevLocalId = localBufferSessionRef.current;
      if (prevLocalId) {
        localBufferSessionRef.current = null;
        remoteDeliveryService.cleanupSession(prevLocalId).catch(() => {});
      }
    };
  }, [effectiveBufferLimitBytes, fullMovieBuffer, preBufferLimitMB, selectedStream]);

  // Poll disk pre-buffer progress so Seekbar shows the full buffered bar ahead of playback.
  useEffect(() => {
    if (!localBufferSessionId || isCasting) return;
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const poll = async () => {
      if (!active || AppState.currentState !== 'active') return;
      const progress = await remoteDeliveryService.getBufferProgress(
        localBufferSessionId,
      );
      if (!active || !progress) return;
      const next = Math.max(0, Math.min(1, progress.bufferedFraction || 0));
      setLocalBufferedFraction(prev => (next > prev ? next : prev));
      if (next >= 0.999 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    timer = setInterval(poll, 1000);
    poll();
    return () => {
      active = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, [isCasting, localBufferSessionId]);

  const selectedPlayerQuality = useMemo(() => {
    const quality = getPlaybackQuality(videoTracks, loadedVideoSize, selectedStream?.quality);
    return {
      icon: getQualityIconName(quality.height),
      label: quality.label,
      height: quality.height,
    };
  }, [loadedVideoSize, selectedStream?.quality, videoTracks]);

  const switchEpisodeByOffset = useCallback(
    (offset: -1 | 1, boundaryMessage: string) => {
      if (!route.params?.episodeList?.length || !activeEpisode) {
        ToastAndroid.show(boundaryMessage, ToastAndroid.SHORT);
        return;
      }
      const currentIndex = route.params.episodeList.findIndex(
        ep =>
          (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
          (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
          (activeEpisode?.sourceLink &&
            ep?.sourceLink &&
            activeEpisode.sourceLink === ep.sourceLink) ||
          activeEpisode === ep,
      );
      const targetIndex = currentIndex + offset;
      if (currentIndex >= 0 && targetIndex >= 0 && targetIndex < route.params.episodeList.length) {
        const targetEpisode = route.params.episodeList[targetIndex];
        // Binge-watching online: don't re-ask on every episode switch.
        if (localDecisionRef.current === 'online') {
          const targetKey = getLocalVideoAssociationKey({
            episode: targetEpisode,
            provider: route.params.providerValue || provider.value,
            infoUrl: continueWatchingId,
          });
          if (targetKey) {
            setLocalDecisions(prev => ({...prev, [targetKey]: 'online'}));
          }
        }
        setActiveEpisode(targetEpisode);
        hasSetInitialAudioRef.current = false;
        hasSetInitialTextRef.current = false;
        setShowControls(true);
      } else {
        ToastAndroid.show(boundaryMessage, ToastAndroid.SHORT);
      }
    },
    [
      activeEpisode,
      continueWatchingId,
      provider.value,
      route.params?.episodeList,
      route.params?.providerValue,
    ],
  );

  const handlePreviousEpisode = useCallback(
    () => switchEpisodeByOffset(-1, 'Already on first episode'),
    [switchEpisodeByOffset],
  );

  // Memoized next episode handler
  const handleNextEpisode = useCallback(
    () => switchEpisodeByOffset(1, 'No more episodes'),
    [switchEpisodeByOffset],
  );

  const handleVideoEnd = useCallback(() => {
    if (consumeEpisodeEnd()) return;
    const allowed = shouldAutoPlayNext({
      enabled: settingsStorage.isAutoPlayNextEpisodeEnabled(),
      hasNext: hasNextEpisode,
      isCasting,
      isMovie: route.params?.type === 'movie',
    });
    if (allowed) setAutoNextVisible(true);
  }, [hasNextEpisode, isCasting, route.params?.type, consumeEpisodeEnd]);

  // Going back in the video means the viewer is not done with it yet.
  const handleVideoSeek = useCallback(
    (e: {currentTime: number; seekTime: number}) => {
      const target = e.seekTime ?? e.currentTime;
      if (isSeekAwayFromEnd(target, videoPositionRef.current.duration)) {
        setAutoNextVisible(false);
      }
    },
    [videoPositionRef],
  );

  useEffect(() => setAutoNextVisible(false), [activeEpisode]);

  // Memoized error handler
  const selectedStreamRef = useRef(selectedStream);
  selectedStreamRef.current = selectedStream;
  const streamDataRef = useRef(streamData);
  streamDataRef.current = streamData;
  // A server that already played is reloaded where it stopped once before an
  // error moves playback to the next server.
  const playbackRetryRef = useRef(NO_PLAYBACK_RETRY);
  const [reloadStart, setReloadStart] = useState<{
    stream: unknown;
    ms: number;
  } | null>(null);
  const reloadStartMs =
    reloadStart?.stream === selectedStream ? reloadStart.ms : undefined;
  // Stream whose links were last refreshed after its reload failed.
  const linkRefreshRef = useRef<unknown>(null);
  const pendingLinkRefreshRef = useRef<{stream: unknown; episodeKey: string} | null>(null);
  const switchToNextStreamRef = useRef(switchToNextStream);
  switchToNextStreamRef.current = switchToNextStream;

  const handleVideoError = useCallback(
    (e: any) => {
      console.log('PlayerError', e);

      if (route.params.localContent) {
        ToastAndroid.show(isContainerParsingError(e)
          ? 'Unable to read the video container.'
          : 'Cannot play this local file. Check the file and reselect its folder if access was lost.', ToastAndroid.LONG);
        navigation.goBack();
        return;
      }

      if ((selectedStreamRef.current?.type === 'local' || isLocalPath(selectedStreamRef.current?.link)) && isContainerParsingError(e)) {
        ToastAndroid.show('Unable to read the video container. Your saved file was kept.', ToastAndroid.LONG);
        return;
      }

      if (selectedStreamRef.current?.type === 'local') {
        if (activeEpisodeKey) {
          clearLocalVideoAssociation(activeEpisodeKey);
        }
        appliedPersistedLocalVideoRef.current = true;
        ToastAndroid.show(
          'Local video not found. Trying online sources...',
          ToastAndroid.SHORT,
        );
        markStreamsOnline();
        const sd = streamDataRef.current;
        setSelectedStream(
          sd && sd.length > 0 ? sd[0] : {server: '', link: '', type: ''},
        );
        setShowControls(true);
        return;
      }

      const failedLocalSession = localBufferSessionRef.current;
      if (failedLocalSession) {
        localBufferSessionRef.current = null;
        setLocalBufferSessionId(null);
        setLocalPlayableUri('');
        setLocalBufferedFraction(0);
        remoteDeliveryService.cleanupSession(failedLocalSession).catch(() => {});
        return;
      }

      const stream = selectedStreamRef.current;
      // Native playback may report another error while extraction is pending.
      // Let that request finish before deciding whether to switch or close.
      if (pendingLinkRefreshRef.current?.stream === stream &&
          pendingLinkRefreshRef.current.episodeKey === activeEpisodeKeyRef.current) {
        return;
      }
      if (!isNetworkPlaybackError(e)) {
        setPlaybackError(
          formatPlaybackErrorDetails(e, {
            decoderMode: decoderModeRef.current,
            streamTitle: stream?.server,
          }),
        );
        setShowControls(true);
        return;
      }
      if (!isTorrentStream(stream) && !isLocalPath(stream?.link)) {
        const {action, state} = decidePlaybackError(
          playbackRetryRef.current,
          stream,
          e,
          Date.now(),
        );
        playbackRetryRef.current = state;
        if (action === 'retry') {
          const position = videoPositionRef.current.position;
          keepPosition(position);
          setReloadStart(prev => ({
            stream,
            ms: getReloadStartMs(
              position,
              prev?.stream === stream ? prev.ms : undefined,
            ),
          }));
          ToastAndroid.show('Playback interrupted, retrying', ToastAndroid.SHORT);
          return;
        }
        // The reload failed too, so the link has likely expired. Ask the
        // provider for new links once; the same server then continues from
        // where it stopped.
        if (state.retried && linkRefreshRef.current !== stream) {
          linkRefreshRef.current = stream;
          const episodeKey = activeEpisodeKeyRef.current;
          const pending = {stream, episodeKey};
          pendingLinkRefreshRef.current = pending;
          ToastAndroid.show('Getting a new link', ToastAndroid.SHORT);
          refreshLinks()
            .catch(() => false)
            .then(refreshed => {
              if (
                refreshed ||
                activeEpisodeKeyRef.current !== episodeKey ||
                selectedStreamRef.current !== stream ||
                !navigation.isFocused()
              ) {
                return;
              }
              if (!switchToNextStreamRef.current()) {
                setPlaybackError({
                  ...formatPlaybackErrorDetails(e, {
                    decoderMode: decoderModeRef.current,
                    streamTitle: stream?.server,
                    exhaustedServers: true,
                  }),
                  exhaustedServers: true,
                });
              }
            })
            .finally(() => {
              // An older request must not clear a new episode's pending guard.
              if (pendingLinkRefreshRef.current === pending) {
                pendingLinkRefreshRef.current = null;
              }
            });
          setShowControls(true);
          return;
        }
      }

      if (!switchToNextStream()) {
        setPlaybackError({
          ...formatPlaybackErrorDetails(e, {
            decoderMode: decoderModeRef.current,
            streamTitle: stream?.server,
            exhaustedServers: true,
          }),
          exhaustedServers: true,
        });
      }
      setShowControls(true);
    },
    [
      activeEpisodeKey,
      clearLocalVideoAssociation,
      keepPosition,
      markStreamsOnline,
      navigation,
      refreshLinks,
      route.params.localContent,
      setSelectedStream,
      setShowControls,
      switchToNextStream,
      videoPositionRef,
    ],
  );

  // Playing a device file skips the stream fetch. Opening the Server tab is the
  // moment the user wants alternatives, so load them then.
  useEffect(() => {
    if (localDecision === 'local' && showSettings && activeTab === 'server') {
      markStreamsOnline();
    }
  }, [activeTab, localDecision, markStreamsOnline, showSettings]);

  const handleSelectLocalVideo = useCallback(async (): Promise<boolean> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'video/*',
          'video/mp4',
          'video/x-matroska',
          'video/quicktime',
          'video/x-msvideo',
          'video/webm',
          'video/x-m4v',
        ],
        multiple: false,

        copyToCacheDirectory: false,
      });

      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setSelectedStream({
          server: 'Local Video',
          link: asset.uri,
          type: 'local',
        });
        setShowSettings(false);
        // Answering the pre-stream prompt with a file: keep online streams
        // unloaded. If streams are already loading/loaded, leave them be.
        const decisionKey = activeEpisodeKeyRef.current;
        if (decisionKey && localDecisionRef.current === 'pending') {
          setLocalDecisions(prev => ({...prev, [decisionKey]: 'local'}));
        }
        // Remember this file against the current episode so reopening it
        // later (e.g. from Continue Watching) resumes it automatically
        // instead of prompting the picker again.
        appliedPersistedLocalVideoRef.current = true;
        if (activeEpisodeKey) {
          setLocalVideoAssociation(
            activeEpisodeKey,
            asset.uri,
            asset.name || undefined,
            continueWatchingId,
          );
        }

        const persisted = await takePersistableUriPermission(asset.uri);

        ToastAndroid.show(
          persisted
            ? `Playing local file: ${asset.name || 'video'}`
            : `Playing local file: ${asset.name || 'video'} (may need to be re-selected after closing the app)`,
          ToastAndroid.LONG,
        );
        return true;
      }
    } catch (err) {
      console.log(err);
      ToastAndroid.show('Could not open the selected file', ToastAndroid.SHORT);
    }
    return false;
  }, [
    activeEpisodeKey,
    continueWatchingId,
    setLocalVideoAssociation,
    setSelectedStream,
    setShowSettings,
  ]);

  useEffect(() => {
    if (isTV || !remoteMediaClient) {
      return;
    }

    const subProgress = remoteMediaClient.onMediaProgressUpdated(
      (progress, duration) => {
        if (
          remotePlaybackManager.isEnding() ||
          remotePlaybackManager.isReloading()
        )
          return;
        const timeline = remotePlaybackManager.mapTimeline(progress, duration);
        if (timeline.duration > 0) {
          useRemoteStore
            .getState()
            .setTimeline(timeline.position, timeline.duration);
        }
      },
      1,
    );

    const subStatus = remoteMediaClient.onMediaStatusUpdated(status =>
      remotePlaybackManager.handleCastStatus(status, selectedStream?.type),
    );

    return () => {
      subProgress.remove();
      subStatus.remove();
    };
  }, [handleProgress, remoteMediaClient, selectedStream?.type]);

  // Cast and DLNA use the same confirmed timeline and persistence as local playback.
  useEffect(() => {
    if (isTV || !isRemoteActive || !processedStreamUrl) return;
    const mediaSuffix = `:${getEpisodeIdentity(activeEpisode)}:${processedStreamUrl}`;
    const unsubscribe = useRemoteStore.subscribe((state, previous) => {
      if (!loadedCastMediaRef.current.endsWith(mediaSuffix)) return;
      if (!state.connectedDevice && previous.connectedDevice) {
        flushProgress();
        return;
      }
      if (state.pendingSeek || state.duration <= 0) return;
      if (
        state.status !== 'playing' &&
        state.status !== 'paused' &&
        state.status !== 'stopped'
      )
        return;
      // A disconnect resets the timeline; retain the final receiver position instead.
      if (!state.connectedDevice) return;
      if (
        state.currentTime === previous.currentTime &&
        state.duration === previous.duration &&
        state.status === previous.status
      )
        return;
      remoteCastPositionRef.current = state.currentTime;
      handleProgressWithTime({
        currentTime: state.currentTime,
        seekableDuration: state.duration,
      });
      if (state.status === 'paused' || state.status === 'stopped')
        flushProgress();
    });
    return () => {
      unsubscribe();
      flushProgress();
    };
  }, [
    activeEpisode,
    processedStreamUrl,
    isRemoteActive,
    handleProgressWithTime,
    flushProgress,
  ]);

  useEffect(() => {
    if (isTV) return;
    if (remoteMediaClient) {
      wasCastingRef.current = true;
      // A newly connected session is a fresh start after any earlier stop.
      remotePlaybackManager.clearEnding();
    }
    // A missing client can mean a suspended connection while the TV still
    // requests our stream. Only a real session-ended event tears delivery down.
  }, [remoteMediaClient]);

  useEffect(() => {
    if (isTV) return;
    const subscription = GoogleCast.getSessionManager().onSessionEnded(() => {
      if (!wasCastingRef.current || remotePlaybackManager.isEnding()) return;
      wasCastingRef.current = false;
      flushProgress();
      loadedCastMediaRef.current = '';
      loadingCastMediaRef.current = '';
      if (useRemoteStore.getState().connectedDevice?.type === 'cast') {
        remotePlaybackManager.stop().catch(() => {});
      }
      const resumePosition = remoteCastPositionRef.current;
      if (resumePosition > 0) playerRef.current?.seek(resumePosition);
      playerRef.current?.resume();
    });
    return () => subscription.remove();
  }, [flushProgress]);

  // Leaving the Cast screen preserves the active remote session and minimizes
  // it into the global Messenger-style floating bubble while browsing.
  useEffect(() => {
    if (isTV) return;
    remotePlaybackManager.clearEnding();
    return navigation.addListener('beforeRemove', () => {
      if (!isRemoteActiveRef.current) return;
      flushProgress();
      if (activeTorrentRef.current) {
        remotePlaybackManager.adoptTorrent(activeTorrentRef.current);
      }
      loadingCastMediaRef.current = '';
      useRemoteStore.getState().setActiveCastContext({
        playerParams: {
          ...route.params,
          linkIndex:
            currentEpisodeIndex >= 0
              ? currentEpisodeIndex
              : route.params?.linkIndex,
        },
        activeEpisode,
      });
      useRemoteStore.getState().setMinimizedToBubble(true);
      useRemoteStore.getState().setCastPopupVisible(false);
    });
  }, [activeEpisode, currentEpisodeIndex, flushProgress, navigation, route.params]);

  // Synchronize stream data, audio tracks, and subtitles to Remote Store
  useEffect(() => {
    if (Platform.isTV || !isRemoteActive) return;

    // 1. Servers (from streamData provider sources)
    const servers: RemoteServer[] = (streamData || []).map(
      (s: any, idx: number) => {
        const {quality, tags} = splitStreamTags(s);
        return {
          id: s.link || String(idx),
          name: s.server || `Server ${idx + 1}`,
          quality,
          tags,
          link: s.link,
        };
      },
    );
    useRemoteStore.getState().setServers(servers, selectedStream?.link);

    // 2. Quality is a video variant of the selected server, never a server.
    // Only real variants are listed; the receiver path fills them in.

    // 3. Audio tracks (strictly from media source, never fake default 'en')
    const remoteAudio: RemoteAudioTrack[] = (audioTracks || []).map(
      (t: any, idx: number) => {
        const lang = t.language && t.language !== 'und' ? t.language : '';
        const title =
          t.title || (lang ? lang.toUpperCase() : `Audio Track ${idx + 1}`);
        return {
          id: String(t.index ?? idx),
          index: typeof t.index === 'number' ? t.index : idx,
          language: lang || (t.title ? t.title : `Track ${idx + 1}`),
          title: title,
          codec: t.type || t.codec,
          isSelected: selectedAudioTrackIndex === idx,
        };
      },
    );

    const currentAudio = useRemoteStore.getState().audioTracks;
    if (
      remoteAudio.length > 0 &&
      (currentAudio.length === 0 || remoteAudio.length >= currentAudio.length)
    ) {
      useRemoteStore
        .getState()
        .setAudioTracks(
          remoteAudio,
          remoteAudio[selectedAudioTrackIndex]?.id || remoteAudio[0]?.id,
        );
    }

    // 4. Subtitles (embedded tracks + external + stream subs)
    const allSubs: RemoteSubtitleTrack[] = [];
    (externalSubs || []).forEach((sub: any, i: number) => {
      if (sub?.uri) {
        allSubs.push({
          id: sub.savedSubtitleId ? `saved_${sub.savedSubtitleId}` : `ext_${i}_${sub.uri}`,
          savedSubtitleId: sub.savedSubtitleId,
          language: sub.language || 'und',
          title: savedSubtitles.find(saved => saved.id === sub.savedSubtitleId)?.title || sub.title || sub.language || `Subtitle ${i + 1}`,
          uri: sub.uri,
          isEmbedded: false,
        });
      }
    });

    if (Array.isArray(selectedStream?.subtitles)) {
      selectedStream.subtitles.forEach((sub: any, i: number) => {
        const uri = sub.url || sub.link;
        if (uri) {
          allSubs.push({
            id: `stream_${i}_${uri}`,
            language: sub.lang || sub.language || 'und',
            title:
              sub.label || sub.title || sub.language || `Subtitle ${i + 1}`,
            uri,
            isEmbedded: false,
          });
        }
      });
    }

    if (Array.isArray(textTracks)) {
      textTracks.forEach((t: any, i: number) => {
        if (findSavedSubtitle(t, savedSubtitles)) return;
        const lang = t.language && t.language !== 'und' ? t.language : '';
        allSubs.push({
          id: `track_${t.index ?? i}`,
          language: lang || 'und',
          title: t.title || (lang ? lang.toUpperCase() : `Track ${i + 1}`),
          isEmbedded: true,
        });
      });
    }

    const currentSubs = useRemoteStore.getState().subtitleTracks;
    if (currentSubs.length > 0 && (allSubs.some(sub => sub.savedSubtitleId) || currentSubs.some(sub => sub.savedSubtitleId))) {
      // Receivers keep track ordinals in already-issued URLs. Add cached tracks
      // at the end and retain the active session's ordering when one is removed.
      const additions = allSubs.filter(sub => sub.savedSubtitleId && !currentSubs.some(current => current.uri === sub.uri));
      if (additions.length) useRemoteStore.getState().setSubtitleTracks([...currentSubs, ...additions]);
    } else if (
      allSubs.length > 0 &&
      (currentSubs.length === 0 || allSubs.length >= currentSubs.length)
    ) {
      const activeSubTrack = allSubs.find(
        (s, idx) => idx === selectedTextTrackIndex,
      );
      useRemoteStore.getState().setSubtitleTracks(allSubs, activeSubTrack?.id);
    }
  }, [
    isRemoteActive,
    streamData,
    selectedStream,
    audioTracks,
    selectedAudioTrackIndex,
    externalSubs,
    savedSubtitles,
    textTracks,
    selectedTextTrackIndex,
  ]);

  // Inspect media tracks directly via native module / direct EBML parser when remote player is active
  useEffect(() => {
    if (Platform.isTV || !isRemoteActive || !processedStreamUrl) return;

    let cancelled = false;
    remoteDeliveryService
      .inspectTracks(
        processedStreamUrl,
        Boolean(isLocalOrDownloadedStream),
        selectedStream?.headers,
      )
      .then(inspected => {
        if (cancelled) return;
        if (inspected.audioTracks && inspected.audioTracks.length > 0) {
          useRemoteStore
            .getState()
            .setAudioTracks(
              inspected.audioTracks,
              inspected.audioTracks[0]?.id,
            );
        }
        if (inspected.subtitleTracks && inspected.subtitleTracks.length > 0) {
          useRemoteStore.getState().setSubtitleTracks(inspected.subtitleTracks);
        }
        if (inspected.videoQualities && inspected.videoQualities.length > 0) {
          useRemoteStore
            .getState()
            .setQualities(
              inspected.videoQualities,
              inspected.videoQualities[0]?.id,
            );
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isRemoteActive,
    processedStreamUrl,
    isLocalOrDownloadedStream,
    selectedStream?.headers,
  ]);

  useEffect(() => {
    // stop() resets the store, which re-runs this effect; that must not reload.
    if (
      isTV ||
      !canCastStream ||
      !processedStreamUrl ||
      remotePlaybackManager.isEnding()
    ) {
      return;
    }
    // Wait until the server list has loaded and the chosen stream is resolved;
    // otherwise a stale or placeholder URL gets sent to the receiver.
    if (streamLoading || isResolvingStream || !selectedStream?.link) {
      return;
    }

    // Ensure processedStreamUrl is synchronized with selectedStream.link for non-torrent streams
    if (
      !selectedStream.link.startsWith('magnet:') &&
      selectedStream.type !== 'torrent' &&
      processedStreamUrl !== selectedStream.link
    ) {
      return;
    }

    // DLNA comes from the store; Cast comes from the live session, so switching
    // Cast devices reloads and the placeholder-then-real-id double load cannot happen.
    const targetDevice: RemoteDevice | null =
      (connectedRemoteDevice?.type === 'dlna' || connectedRemoteDevice?.type === 'vega-cast')
        ? connectedRemoteDevice
        : remoteMediaClient && castDevice
          ? {
              id: castDevice.deviceId,
              name: castDevice.friendlyName || 'Cast device',
              type: 'cast',
              model: castDevice.modelName,
            }
          : null;

    if (!targetDevice) {
      return;
    }

    const canonicalStreamUrl = isTorrentStream(selectedStream)
      ? processedStreamUrl
      : selectedStream.link;
    const mediaKey = `${targetDevice.id}:${getEpisodeIdentity(activeEpisode)}:${canonicalStreamUrl}`;
    if (
      loadedCastMediaRef.current === mediaKey ||
      loadingCastMediaRef.current === mediaKey
    ) {
      return;
    }
    loadingCastMediaRef.current = mediaKey;

    let cancelled = false;
    const loadRemoteMedia = async () => {
      try {
        if (targetDevice.type === 'cast' && remoteMediaClient) {
          remotePlaybackManager.initCastClient(remoteMediaClient);
        }

        const remoteSubtitles: RemoteSubtitleTrack[] = [];
        externalSubs.forEach((sub: any, i: number) => {
          if (sub?.uri) {
            remoteSubtitles.push({
              id: sub.savedSubtitleId ? `saved_${sub.savedSubtitleId}` : `ext_${i}_${sub.uri}`,
              savedSubtitleId: sub.savedSubtitleId,
              language: sub.language || 'und',
              title: savedSubtitles.find(saved => saved.id === sub.savedSubtitleId)?.title || sub.title || sub.language || `Subtitle ${i + 1}`,
              uri: sub.uri,
              isEmbedded: false,
            });
          }
        });
        if (Array.isArray(selectedStream?.subtitles)) {
          selectedStream.subtitles.forEach((sub: any, i: number) => {
            const uri = sub.url || sub.link;
            if (uri) {
              remoteSubtitles.push({
                id: `stream_${i}_${uri}`,
                language: sub.lang || sub.language || 'und',
                title:
                  sub.label || sub.title || sub.language || `Subtitle ${i + 1}`,
                uri,
                isEmbedded: false,
              });
            }
          });
        }
        if (Array.isArray(textTracks)) {
          textTracks.forEach((t: any, i: number) => {
            remoteSubtitles.push({
              id: `track_${t.index ?? i}`,
              language: t.language || 'und',
              title: t.title || t.language || `Track ${i + 1}`,
              isEmbedded: true,
            });
          });
        }

        const remoteAudio: RemoteAudioTrack[] = (audioTracks || []).map(
          (t: any, idx: number) => ({
            id: String(t.index ?? idx),
            index: typeof t.index === 'number' ? t.index : idx,
            language: t.language || 'und',
            title: t.title || t.language || `Audio Track ${idx + 1}`,
            codec: t.type,
            isSelected: selectedAudioTrackIndex === idx,
          }),
        );

        const candidateDuration =
          Number.isFinite(videoPositionRef.current?.duration) &&
          videoPositionRef.current.duration > 0
            ? videoPositionRef.current.duration
            : Number.isFinite(syncedDuration) && syncedDuration > 0
              ? syncedDuration
              : readCachedProgress(activeEpisode?.link).duration > 0
                ? readCachedProgress(activeEpisode?.link).duration
                : undefined;

        await remotePlaybackManager.startRemotePlayback(targetDevice, {
          servers:useRemoteStore.getState().servers,
          serverId:selectedStream?.link,
          providerStream:selectedStream||undefined,
          sourceUrl: processedStreamUrl,
          sourceType: selectedStream?.type,
          isLocal: Boolean(isLocalOrDownloadedStream),
          title: route.params?.primaryTitle || 'AAK Stream Media',
          subtitle: activeEpisode?.title || route.params?.secondaryTitle,
          artwork:
            route.params?.poster?.background || route.params?.poster?.poster,
          headers:
            selectedStream?.headers || selectedStreamRef.current?.headers,
          duration: candidateDuration,
          drm: selectedStream?.drm,
          isLive:
            playbackWindow.isLive ||
            ['live', 'iptv', 'ts'].includes(
              String(selectedStream?.type || '').toLowerCase(),
            ),
          audioTracks:
            useRemoteStore.getState().audioTracks.length > remoteAudio.length
              ? useRemoteStore.getState().audioTracks
              : remoteAudio,
          subtitles:
            useRemoteStore.getState().subtitleTracks.length >
            remoteSubtitles.length
              ? useRemoteStore.getState().subtitleTracks
              : remoteSubtitles,
          initialPosition: Math.max(
            0,
            hasProgressRef.current
              ? videoPositionRef.current.position
              : Number.isFinite(watchedDuration)
                ? watchedDuration
                : 0,
          ),
        });

        if (loadingCastMediaRef.current === mediaKey) {
          loadedCastMediaRef.current = mediaKey;
          wasCastingRef.current = true;
          useRemoteStore.getState().setActiveCastContext({
            playerParams: {
              ...route.params,
              linkIndex:
                currentEpisodeIndex >= 0
                  ? currentEpisodeIndex
                  : route.params?.linkIndex,
            },
            activeEpisode,
          });
          playerRef.current?.pause();
          if (!cancelled) setToast(`Playing on ${targetDevice.name}`, 2000);
          if (
            !cancelled &&
            useRemoteStore.getState().minimizedToBubble &&
            !forceLocalPlayback &&
            !autoMinimizedCastRef.current &&
            navigation.canGoBack()
          ) {
            autoMinimizedCastRef.current = true;
            useRemoteStore.getState().setCastPopupVisible(false);
            navigation.goBack();
          }
        }
      } catch (error) {
        if (isRemotePlaybackCanceled(error)) return;
        console.warn('Failed to load media on remote device:', error);
        if (!cancelled && loadingCastMediaRef.current === mediaKey) {
          loadedCastMediaRef.current = '';
          setToast(
            'This stream could not be played on the remote device',
            3000,
          );
        }
      } finally {
        if (loadingCastMediaRef.current === mediaKey)
          loadingCastMediaRef.current = '';
      }
    };

    loadRemoteMedia().catch(e => {
      if (isRemotePlaybackCanceled(e)) return;
      console.warn('Unhandled loadRemoteMedia error:', e);
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeEpisode,
    canCastStream,
    castDevice,
    isResolvingStream,
    selectedStream?.link,
    streamLoading,
    connectedRemoteDevice,
    externalSubs,
    isLocalOrDownloadedStream,
    playbackRate,
    processedStreamUrl,
    remoteMediaClient,
    route.params?.poster?.background,
    route.params?.poster?.poster,
    route.params?.primaryTitle,
    route.params?.secondaryTitle,
    selectedStream?.headers,
    selectedStream?.subtitles,
    audioTracks,
    selectedAudioTrackIndex,
    textTracks,
    videoPositionRef,
    watchedDuration,
    setToast,
  ]);

  useFocusEffect(useCallback(() => {
    playerFocusedRef.current = true;
    if (isRemoteActive) {
      exitFullScreen();
    } else {
      reapplyFullscreenMode(
        isFullScreenRef.current,
        () => playerFocusedRef.current && !isRemoteActiveRef.current && isFullScreenRef.current,
      );
    }

    return () => {
      playerFocusedRef.current = false;
      if (isTV) {
        Orientation.unlockAllOrientations();
      } else {
        Orientation.lockToPortrait();
      }
      exitFullScreen();
    };
  }, [isRemoteActive]));

  useEffect(() => {
    isFullScreenRef.current = isFullScreen;
  }, [isFullScreen]);

  // The portrait remote screen keeps the system bars; only local playback is immersive.
  const applyPlayerSystemBars = useCallback(() => {
    if (!playerFocusedRef.current) return;
    if (isRemoteActiveRef.current) {
      exitFullScreen();
      return;
    }
    reapplyFullscreenMode(
      isFullScreenRef.current,
      () => playerFocusedRef.current && !isRemoteActiveRef.current && isFullScreenRef.current,
    );
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (nextAppState === 'active') {
          applyPlayerSystemBars();
        }
      },
    );

    return () => {
      subscription.remove();
    };
  }, [applyPlayerSystemBars]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (isTV && scrubPosition !== null) {
          cancelScrub();
          return true;
        }
        if (showEpisodeSidebar) {
          setShowEpisodeSidebar(false);
          return true;
        }
        if (showSettings) {
          setShowSettings(false);
          return true;
        }
        if (isTV && showControls) {
          hideTVControls();
          return true;
        }
        exitFullScreen();
        navigation.goBack();
        return true;
      },
    );

    return () => {
      subscription.remove();
    };
  }, [
    cancelScrub,
    hideTVControls,
    navigation,
    scrubPosition,
    showControls,
    showEpisodeSidebar,
    showSettings,
  ]);

  // Reset track selections when stream changes
  useEffect(() => {
    hasSetInitialAudioRef.current = false;
    hasSetInitialTextRef.current = false;
    setSelectedAudioTrackIndex(0);
    setSelectedTextTrackIndex(1000);
    setSelectedQualityIndex(1000);
    resetVideoTracks();
  }, [
    selectedStream,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
    setSelectedQualityIndex,
    resetVideoTracks,
  ]);

  // Initialize search query
  useEffect(() => {
    setSearchQuery(route.params?.primaryTitle || '');
  }, [route.params?.primaryTitle]);

  // Set last selected audio and subtitle tracks
  useEffect(() => {
    const lastAudioTrack = cacheStorage.getString('lastAudioTrack') || 'auto';
    const lastAudioTrackTitle = cacheStorage.getString('lastAudioTrackTitle') || '';
    const lastTextTrack = cacheStorage.getString('lastTextTrack') || 'auto';

    if (!hasSetInitialAudioRef.current && audioTracks.length > 0) {
      hasSetInitialAudioRef.current = true;
      if (lastAudioTrack && lastAudioTrack !== 'auto') {
        let audioTrackIndex = audioTracks.findIndex(
          track =>
            track.language === lastAudioTrack &&
            (!lastAudioTrackTitle || track.title === lastAudioTrackTitle),
        );
        if (audioTrackIndex === -1) {
          audioTrackIndex = audioTracks.findIndex(
            track => track.language === lastAudioTrack,
          );
        }
        if (audioTrackIndex !== -1) {
          const matchedAudio = audioTracks[audioTrackIndex];
          setSelectedAudioTrack({
            type: SelectedTrackType.INDEX,
            value: matchedAudio.index ?? audioTrackIndex,
          });
          setSelectedAudioTrackIndex(audioTrackIndex);
        }
      }
    }

    if (!hasSetInitialTextRef.current && textTracks.length > 0) {
      hasSetInitialTextRef.current = true;
      if (lastTextTrack === '__disabled__') {
        setSelectedTextTrack({type: SelectedTrackType.DISABLED});
        setSelectedTextTrackIndex(1000);
        return;
      }

      let matchedTrack =
        lastTextTrack && lastTextTrack !== 'auto'
          ? textTracks.find(
              track =>
                track.language === lastTextTrack ||
                track.title === lastTextTrack ||
                track.language?.toLowerCase() === lastTextTrack.toLowerCase(),
            )
          : undefined;

      if (!matchedTrack) {
        matchedTrack = textTracks.find(
          track =>
            track.title?.includes('(Downloaded)') ||
            track.uri?.startsWith('file://') ||
            track.uri?.startsWith('content://'),
        );
      }

      if (matchedTrack) {
        setSelectedTextTrack({
          type: SelectedTrackType.INDEX,
          value: String(matchedTrack.index),
        });
        setSelectedTextTrackIndex(matchedTrack.index);
      }
    }
  }, [
    textTracks,
    audioTracks,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
  ]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (unlockButtonTimerRef.current) {
        clearTimeout(unlockButtonTimerRef.current);
      }
    };
  }, [unlockButtonTimerRef]);

  // Animation effects
  useEffect(() => {
    // Loading animations
    if (streamLoading || isResolvingStream || !processedStreamUrl) {
      loadingOpacity.value = withTiming(1, {duration: 250});
      loadingScale.value = withTiming(1, {duration: 250});
    }
  }, [isResolvingStream, streamLoading, processedStreamUrl]);

  useEffect(() => {
    // Lock button animations
    const shouldShow =
      (isPlayerLocked && showUnlockButton) || (!isPlayerLocked && showControls);
    lockButtonTranslateY.value = withTiming(shouldShow ? 0 : -150, {
      duration: 250,
    });
    lockButtonOpacity.value = withTiming(shouldShow ? 1 : 0, {
      duration: 250,
    });
  }, [isPlayerLocked, showUnlockButton, showControls]);

  useEffect(() => {
    // 2x speed text visibility
    textVisibility.value = withTiming(isTextVisible ? 1 : 0, {duration: 250});

    // Speed icon blinking animation
    if (isTextVisible) {
      speedIconOpacity.value = withRepeat(
        withSequence(
          withTiming(1, {duration: 250}),
          withTiming(0, {duration: 150}),
          withTiming(1, {duration: 150}),
        ),
        -1,
      );
    } else {
      speedIconOpacity.value = withTiming(1, {duration: 150});
    }
  }, [isTextVisible]);

  useEffect(() => {
    // Toast visibility
    toastOpacity.value = withTiming(showToast ? 1 : 0, {duration: 250});
  }, [showToast]);

  // The settings sheet hides the HUD but only renders in normal playback.
  // Close it when it cannot render, so the HUD never stays hidden.
  useEffect(() => {
    if (showSettings && (isCasting || streamLoading || isPlayerLocked)) {
      setShowSettings(false);
    }
  }, [isCasting, isPlayerLocked, setShowSettings, showSettings, streamLoading]);

  useEffect(() => {
    // Episode sidebar visibility
    sidebarTranslateX.value = withTiming(showEpisodeSidebar ? 0 : 400, {
      duration: 250,
    });
    sidebarBackdropOpacity.value = withTiming(showEpisodeSidebar ? 1 : 0, {
      duration: 250,
    });
  }, [showEpisodeSidebar]);

  useEffect(() => {
    if (showEpisodeSidebar && route.params?.episodeList?.length) {
      const activeIdx = route.params.episodeList.findIndex(
        ep =>
          (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
          (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
          (activeEpisode?.sourceLink &&
            ep?.sourceLink &&
            activeEpisode.sourceLink === ep.sourceLink) ||
          activeEpisode === ep,
      );
      if (activeIdx >= 0) {
        const timer = setTimeout(() => {
          try {
            episodeListRef.current?.scrollToIndex({
              index: activeIdx,
              animated: true,
              viewPosition: 0.3,
            });
          } catch {
            episodeListRef.current?.scrollToOffset({
              offset: Math.max(0, activeIdx * 70 - 40),
              animated: true,
            });
          }
        }, 120);
        return () => clearTimeout(timer);
      }
    }
  }, [showEpisodeSidebar, activeEpisode, route.params?.episodeList]);

  useEffect(() => {
    // Handle fullscreen toggle
    applyPlayerSystemBars();
  }, [applyPlayerSystemBars, isFullScreen, isRemoteActive]);

  const handleShowControls = useCallback(() => {
    if (!isTV) setShowControls(true);
  }, [setShowControls]);
  const handleHideControls = useCallback(() => {
    if (!isTV) setShowControls(false);
  }, [setShowControls]);
  const handleAudioTracks = useCallback(
    (e: any) => {
      if (e?.audioTracks) processAudioTracks(e.audioTracks);
    },
    [processAudioTracks],
  );
  const selectedTextTrackIndexRef = useRef(selectedTextTrackIndex);
  selectedTextTrackIndexRef.current = selectedTextTrackIndex;

  const handleTextTracks = useCallback(
    (e: any) => {
      const tracks = e?.textTracks || [];
      setTextTracks(tracks);
      const selectedSaved = tracks.find((track: any) => track.selected && track.title?.startsWith('vega-saved-subtitle:'));
      if (selectedSaved) {setSelectedTextTrackIndex(selectedSaved.index); return;}
      if (selectedTextTrackIndexRef.current === 1000 && tracks.length > 0) {
        const downloadedTrack = tracks.find(
          (t: any) =>
            t.title?.toLowerCase().includes('downloaded') ||
            t.title?.toLowerCase().includes('local'),
        );
        if (downloadedTrack) {
          setSelectedTextTrack({
            type: SelectedTrackType.INDEX,
            value: String(downloadedTrack.index),
          });
          setSelectedTextTrackIndex(downloadedTrack.index);
        }
      }
    },
    [setTextTracks, setSelectedTextTrackIndex],
  );
  const handleVideoTracks = useCallback(
    (e: any) => {
      if (e?.videoTracks) processVideoTracks(e.videoTracks);
    },
    [processVideoTracks],
  );
  const handleSeekSnap = useCallback(() => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
  }, []);

  const handleVideoLoadCallback = useCallback(
    (e: any) => {
      setPlaybackError(null);
      const decoderRestart = decoderRestartRef.current;
      decoderRestartRef.current = false;
      refreshDecoderStatus();
      if (isLocalOrDownloadedStream) {
        setLoadedLocalEpisodeKey(activeEpisodeKey);
      }
      handleVideoLoad(e?.naturalSize);
      // ExoPlayer drops a video track this device cannot decode (for example
      // 10-bit HEVC) and plays the audio over a black screen. It reports a
      // 0x0 size in that case; tell the user instead of showing black video.
      if (
        Platform.OS === 'android' &&
        e?.naturalSize &&
        !e.naturalSize.width &&
        !e.naturalSize.height
      ) {
        ToastAndroid.show(
          decoderModeRef.current === 'hardware'
            ? "Hardware decoder can't decode this video. Try HW -> SW or another server."
            : "This device can't play this video format. Try another server.",
          ToastAndroid.LONG,
        );
      }
      if (e?.videoTracks && e.videoTracks.length > 0) {
        processVideoTracks(e.videoTracks);
      }
      if (e?.audioTracks && e.audioTracks.length > 0) {
        processAudioTracks(e.audioTracks);
      }
      if (e?.textTracks && e.textTracks.length > 0) {
        setTextTracks(e.textTracks);
      }
      videoLoadedRef.current = true;
      playbackRetryRef.current = markPlaybackLoaded(
        playbackRetryRef.current,
        selectedStreamRef.current,
        Date.now(),
      );
      const torrentHash = activeTorrentRef.current;
      if (torrentHash && Number(e?.duration) > 0) {
        torrentManager
          .setStreamDuration(torrentHash, Number(e.duration))
          .catch(() => {});
      }
      const nextWindow = playbackTimeline(e as LiveTimelineEvent, Number(e?.duration));
      playbackWindowRef.current = nextWindow;
      setPlaybackWindow(nextWindow);
      const wd = nextWindow.isLive ? 0 : getStartPosition();
      markStreamLoaded();
      // A source opened at its start position is already there.
      const loadedAt = Number(e?.currentTime) || 0;
      if (nextWindow.isLive && nextWindow.canSeek && !decoderRestart) {
        playerRef.current?.seek(nextWindow.duration);
      }
      if (!decoderRestart && wd > 5 && Math.abs(loadedAt - wd) > 2) {
        playerRef.current?.seek(wd);
        resumeAppliedRef.current = true;
      }
      if (!decoderRestart) playerRef?.current?.resume();
    },
    [
      refreshDecoderStatus,
      handleVideoLoad,
      activeEpisodeKey,
      isLocalOrDownloadedStream,
      processVideoTracks,
      processAudioTracks,
      setTextTracks,
      getStartPosition,
      markStreamLoaded,
    ],
  );

  // Keep main player controls clean without on-screen seek buttons; double-tap still seeks.
  const videoPlayerProps = useMemo(
    () => ({
      disableGesture: isPlayerLocked || !enableSwipeGesture,
      doubleTapTime: 200,
      disableSeekButtons: true,
      imdbLogo: resolvedImdb.logo,
      imdbTitle: resolvedImdb.title,
      loadingBackdrop: hourglassArtwork,
      showControls,
      showOnStart: showControls,
      // TV visibility and its idle timer are owned by usePlayerTVControls.
      alwaysShowControls: isTV,
      source: {
        textTracks: externalSubs,
        uri:
          (isTorrentStream(selectedStream)
            ? processedStreamUrl
            : localPlayableUri || processedStreamUrl || selectedStream.link) || '',
        startPosition: torrentStartMs ?? reloadStartMs,
        bufferConfig: {
          // Stremio-style unlimited movie buffering when enabled: removes the 10-minute
          // time cutoff and enables a 4 GB on-disk LRU cache for HTTP progressive streams,
          // while RNVLoadControl bounds RAM safely against Java heap.
          minBufferMs: fullMovieBuffer ? 15000 : 8000,
          maxBufferMs: fullMovieBuffer ? 12 * 60 * 60 * 1000 : 10 * 60 * 1000,
          bufferForPlaybackMs: fullMovieBuffer ? 1200 : 1500,
          bufferForPlaybackAfterRebufferMs: fullMovieBuffer ? 2500 : 3000,
          backBufferDurationMs:
            backBufferMB > 0
              ? fullMovieBuffer
                ? 2 * 60 * 60 * 1000
                : 10 * 60 * 1000
              : 0,
          forwardBufferMB: fullMovieBuffer
            ? Math.max(forwardBufferMB, 512)
            : forwardBufferMB,
          backBufferMB,
          maxHeapAllocationPercent: fullMovieBuffer ? 0.35 : 0.18,
          minBufferMemoryReservePercent: fullMovieBuffer ? 0.12 : 0.2,
          minBackBufferMemoryReservePercent: fullMovieBuffer ? 0.15 : 0.25,
          cacheSizeMB:
            !localPlayableUri &&
            fullMovieBuffer &&
            !selectedStream?.drm &&
            !isLocalOrDownloadedStream &&
            !isTorrentStream(selectedStream) &&
            !settingsStorage.getParallelStreaming()
              ? 4096
              : 0,
        },
        shouldCache: !selectedStream?.drm,
        ...(selectedStream?.type === 'm3u8' && {type: 'm3u8'}),
        ...(selectedStream?.type === 'mpd' && {type: 'mpd'}),
        headers: selectedStream?.headers,
        drm: getStreamDrm(selectedStream?.drm),
        metadata: {
          title: route.params?.primaryTitle,
          subtitle: activeEpisode?.title,
          artist: activeEpisode?.title,
          description: activeEpisode?.title,
          imageUri: route.params?.poster?.poster,
        },
      },
      onProgress: handleProgressWithTime,
      skips: combinedSkips,
      onLoad: handleVideoLoadCallback,
      videoRef: playerRef,
      rate: playbackRate,
      subtitleDelayMs,
      audioDelayMs,
      subtitleStyle,
      title: {
        primary:
          route.params?.primaryTitle && route.params?.primaryTitle?.length > 70
            ? route.params?.primaryTitle.slice(0, 70) + '...'
            : route.params?.primaryTitle || '',
        secondary: activeEpisode?.title,
      },
      navigator: navigation,
      seekColor: primary,
      showDuration: true,
      toggleResizeModeOnFullscreen: false,
      onShowControls: handleShowControls,
      onHideControls: handleHideControls,
      rewindTime: settingsStorage.getSeekInterval(),
      isFullscreen: true,
      disableFullscreen: true,
      disableVolume: true,
      showHours: true,
      progressUpdateInterval: 1000,
      bufferingStrategy: BufferingStrategyType.DEPENDING_ON_MEMORY,
      showNotificationControls: showMediaControls,
      // debug: {enable: true, thread: false},
      onError: handleVideoError,
      resizeMode,
      selectedAudioTrack,
      onAudioTracks: handleAudioTracks,
      selectedTextTrack,
      onTextTracks: handleTextTracks,
      onVideoTracks: handleVideoTracks,
      selectedVideoTrack,
      style: {flex: 1, zIndex: 100},
      controlAnimationTiming: 350,
      useAnimations: useSharedControlAnimations,
      controlTimeoutDelay: 10000,
      hideAllControlls:
        isTV || isPlayerLocked || showSettings || showEpisodeSidebar,
      onSeekSnap: handleSeekSnap,
      onEnd: handleVideoEnd,
      onSeek: handleVideoSeek,
      ...(isTV
        ? {
            paused: isPaused,
          }
        : {}),
    }),
    [
      isPlayerLocked,
      showSettings,
      showEpisodeSidebar,
      externalSubs,
      selectedStream.link,
      selectedStream.type,
      selectedStream.headers,
      selectedStream.drm,
      activeEpisode?.title,
      handleProgressWithTime,
      combinedSkips,
      handleVideoLoadCallback,
      playbackRate,
      subtitleDelayMs,
      subtitleStyle,
      audioDelayMs,
      primary,
      navigation,
      handleShowControls,
      handleHideControls,
      isPaused,
      showMediaControls,
      handleVideoError,
      resizeMode,
      selectedAudioTrack,
      handleAudioTracks,
      selectedTextTrack,
      handleTextTracks,
      handleVideoTracks,
      selectedVideoTrack,
      handleSeekSnap,
      handleVideoEnd,
      handleVideoSeek,
      processedStreamUrl,
      localPlayableUri,
      torrentStartMs,
      reloadStartMs,
      enableSwipeGesture,
      resolvedImdb.logo,
      resolvedImdb.title,
      hourglassArtwork,
      showControls,
      useSharedControlAnimations,
      forwardBufferMB,
      backBufferMB,
      fullMovieBuffer,
    ],
  );

  const handleSettingsMenuFocus = useCallback(
    () => setSettingsCloseFocused(false),
    [],
  );
  const handleSelectMenuStream = useCallback(
    (stream: Stream) => {
      setSelectedStream(stream);
      appliedPersistedLocalVideoRef.current = true;
      if (activeEpisodeKey) clearLocalVideoAssociation(activeEpisodeKey);
      setShowSettings(false);
      playerRef.current?.resume();
    },
    [setSelectedStream, activeEpisodeKey, clearLocalVideoAssociation],
  );
  useEffect(()=>vegaCastService.setServerSelector((server,position)=>{
    if(useRemoteStore.getState().connectedDevice?.type!=='vega-cast')throw new Error('AAK Cast is not connected');
    const stream=streamData?.find((item:any)=>item.link===server.id||item.link===server.link);
    if(!stream)throw new Error('This server is no longer available');
    videoPositionRef.current={...videoPositionRef.current,position};hasProgressRef.current=true;
    remoteCastPositionRef.current=position;
    setSelectedStream(stream);appliedPersistedLocalVideoRef.current=true;
    if(activeEpisodeKey)clearLocalVideoAssociation(activeEpisodeKey);
  }),[streamData,setSelectedStream,activeEpisodeKey,clearLocalVideoAssociation,videoPositionRef,hasProgressRef]);
  const handleSelectMenuQuality = useCallback(
    (index: number) => {
      if (index === 1000) {
        setSelectedVideoTrack({type: SelectedVideoTrackType.AUTO, value: ''});
      } else {
        const track = videoTracks[index];
        if (!track) return;
        if (typeof track.index === 'number' && track.index >= 0) {
          setSelectedVideoTrack({
            type: SelectedVideoTrackType.INDEX,
            value: String(track.index),
          });
        } else if (track.height) {
          setSelectedVideoTrack({
            type: SelectedVideoTrackType.RESOLUTION,
            value: String(track.height),
          });
        }
      }
      setSelectedQualityIndex(index);
    },
    [videoTracks, setSelectedVideoTrack, setSelectedQualityIndex],
  );

  const handleControlHaptic = useCallback(() => {
    if (!isTV && settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
  }, []);
  const openControlEditor = useCallback(() => {
    handleControlHaptic();
    setShowSettings(false);
    setEditorControls(toolbarControlsRef.current);
    setShowMoreControls(false);
    setEditingControls(true);
  }, [handleControlHaptic]);
  const closeControlEditor = useCallback(() => {
    setEditingControls(false);
    setShowControls(true);
  }, []);
  const saveControlLayout = useCallback(
    (layout: PlayerControlLayout, hidden: PlayerControlId[], appearance: PlayerControlStyle, ambient?: {enabled: boolean; intensity: number; spread: number; responseMs: number}, subtitle?: SubtitleQuickStyle) => {
      if (subtitle) {
        settingsStorage.setSubtitleFontSize(subtitle.fontSize);
        settingsStorage.setSubtitleTextOpacity(subtitle.textOpacity);
        settingsStorage.setSubtitleOpacity(subtitle.opacity);
        settingsStorage.setSubtitleBottomPadding(subtitle.paddingBottom);
        setSubtitleStyle(readSubtitleStyle());
      }
      if (ambient) {
        settingsStorage.setAmbientVideoEnabled(ambient.enabled);
        settingsStorage.setAmbientIntensity(ambient.intensity);
        settingsStorage.setAmbientSpread(ambient.spread);
        settingsStorage.setAmbientResponseMs(ambient.responseMs);
        setAmbientConfig(ambient);
      }
      settingsStorage.setPlayerControlLayout(layout);
      settingsStorage.setHiddenPlayerControls(hidden);
      setHiddenControls(hidden);
      setControlLayout(layout);
      settingsStorage.setPlayerControlStyle(appearance);
      setControlStyle(appearance);
    },
    [],
  );
  const openToolbarTab = (
    tab: 'audio' | 'subtitle' | 'speed' | 'server' | 'sleep',
  ) => {
    setActiveTab(tab);
    setShowSettings(true);
  };
  const changeVideoDecoder = async () => {
    if (decoderSwitchBusyRef.current) return;
    const tag = findNodeHandle(nativeVideoViewRef.current);
    if (!tag || !NativeModules.VideoDecoder) return;
    decoderSwitchBusyRef.current = true;
    decoderRestartRef.current = true;
    handleControlHaptic();
    setShowControls(true);
    try {
      const next = decoderMode === 'hardware' ? 'software' : 'hardware';
      manualDecoderModeRef.current = next;
      setToast(`Switching to ${next === 'software' ? 'FFmpeg SW' : 'HW'} decoder`, 1500);
      const status = await NativeModules.VideoDecoder.setMode(tag, next);
      if (status?.restarting) {
        setPlaybackError(null);
      } else {
        decoderRestartRef.current = false;
        if (status?.mode !== next) setToast('Selected decoder unavailable. Keeping the current decoder.', 2500);
        manualDecoderModeRef.current = null;
      }
      setDecoderMode(status?.mode === 'software' ? 'software' : 'hardware');
    } catch (error) {
      manualDecoderModeRef.current = null;
      decoderRestartRef.current = false;
      setToast(error instanceof Error ? error.message : 'Could not change the video decoder', 2500);
    } finally { decoderSwitchBusyRef.current = false; }
  };
  const toolbarControls: PlayerControl[] = [
    {
      id: 'decoder', title: 'Video decoder', icon: 'memory',
      iconText: decoderMode === 'hardware' ? 'HW' : 'SW',
      label: 'Decoder',
      shortLabel: 'Decoder',
      visible: Platform.OS === 'android', onPress: changeVideoDecoder,
    },
    {
      id: 'sleep',
      title: 'Sleep timer',
      label:
        sleepTimer.option === 'off'
          ? 'Sleep'
          : sleepTimer.option === 'episode'
            ? 'Ep end'
            : `${sleepMinutesLeft ?? sleepTimer.option}m`,
      icon: 'power-sleep',
      visible: showSleepTimer,
      onPress: () => openToolbarTab('sleep'),
    },
    {
      id: 'lock',
      title: 'Lock player',
      label: 'Lock',
      icon: 'lock-open-outline',
      visible: !isTV,
      onPress: togglePlayerLock,
    },
    {
      id: 'cast',
      title: 'Cast video',
      label: 'Cast',
      icon: 'cast',
      visible: !isTV && canCastStream,
      onPress: () => {
        flushProgress();
        setCastRequested(true);
      },
    },
    {
      id: 'audio',
      title: 'Audio',
      label: languageLabel(audioTracks[selectedAudioTrackIndex]?.language, 'Auto'),
      shortLabel: shortLanguageLabel(audioTracks[selectedAudioTrackIndex]?.language, 'Auto'),
      icon: 'waveform',
      visible: true,
      onPress: () => openToolbarTab('audio'),
    },
    {
      id: 'subtitle',
      title: 'Subtitles',
      label:
        selectedTextTrackIndex === 1000
          ? 'None'
          : languageLabel(textTracks[selectedTextTrackIndex]?.language, 'None'),
      shortLabel: selectedTextTrackIndex === 1000 ? 'None' : shortLanguageLabel(textTracks[selectedTextTrackIndex]?.language, 'None'),
      icon: 'subtitles-outline',
      visible: true,
      onPress: () => openToolbarTab('subtitle'),
    },
    {
      id: 'speed',
      title: 'Playback speed',
      label: `${playbackRate === 1 ? '1.0' : playbackRate}x`,
      icon: 'speedometer',
      visible: true,
      onPress: () => openToolbarTab('speed'),
    },
    {
      id: 'pip',
      title: 'Picture in picture',
      label: 'PIP',
      icon: 'picture-in-picture-bottom-right-outline',
      visible: !isTV,
      onPress: () => playerRef.current?.enterPictureInPicture(),
    },
    {
      id: 'server',
      title: 'Server and quality',
      label: selectedPlayerQuality.label,
      icon: selectedPlayerQuality.icon,
      materialIcon: true,
      visible: true,
      onPress: () => openToolbarTab('server'),
    },
    {
      id: 'resize',
      title: 'Video fit',
      label:
        resizeMode === ResizeMode.NONE
          ? 'Fit'
          : resizeMode === ResizeMode.COVER
            ? 'Cover'
            : resizeMode === ResizeMode.STRETCH
              ? 'Stretch'
              : 'Contain',
      icon: 'fit-to-screen-outline',
      visible: true,
      onPress: handleResizeMode,
    },
    {
      id: 'rotate',
      title: playerIsPortrait ? 'Rotate to landscape' : 'Rotate to portrait',
      label: 'Rotate',
      icon: 'screen-rotation',
      visible: !isTV,
      onPress: () => {
        const next = playerIsPortrait ? 'landscape' : 'portrait_up';
        settingsStorage.setPlayerManualOrientation(next);
        setManualOrientation(next);
        setShowControls(true);
      },
    },
    {
      id: 'episodes',
      title: 'Episodes',
      label: 'Episodes',
      icon: 'playlist-play',
      visible: hasMultipleEpisodes,
      onPress: () => setShowEpisodeSidebar(true),
    },
    {
      id: 'next',
      title: 'Next episode',
      label: 'Next',
      icon: 'skip-next-outline',
      visible:
        hasNextEpisode &&
        hasProgressRef.current &&
        videoPositionRef.current.duration > 0 &&
        videoPositionRef.current.position / videoPositionRef.current.duration > 0.8,
      onPress: handleNextEpisode,
    },
    {
      id: 'settings', title: 'Settings', label: 'Settings', icon: 'cog-outline',
      visible: true, onPress: () => setShowMoreControls(true),
    },
  ];
  for (const control of toolbarControls) {
    control.visible = control.visible && (control.id === 'settings' || !hiddenControls.includes(control.id));
  }
  const moreControls = fittedControlLayout.more.map(id => toolbarControls.find(control => control.id === id)).filter((control): control is PlayerControl => Boolean(control?.visible));
  const settingsControl = toolbarControls.find(control => control.id === 'settings')!;
  settingsControl.visible = moreControls.length > 0;
  toolbarControlsRef.current = toolbarControls;
  const topControlCount = fittedControlLayout.top.filter(id =>
    toolbarControls.some(control => control.id === id && control.visible),
  ).length;
  const showQuickRotatePill = !isTV && hiddenControls.includes('rotate');
  const toolbarHeaderInset = topControlCount * (24 * controlStyle.scale + 8) +
    Math.max(0, topControlCount - 1) * 20 * controlStyle.scale + 24 +
    20 + hdrWidth + (playbackWindow.isLive ? liveBadgeWidth || 64 * controlStyle.scale : 0) +
    (showQuickRotatePill ? 24 * controlStyle.scale + 24 : 0);

  const subtitleControlsVisible = showControls && !isCasting && !isPlayerLocked &&
    !showSettings && !showEpisodeSidebar && !editingControls;
  const playbackSubtitleStyle = {
    ...subtitleStyle,
    paddingBottom: subtitleControlsVisible
      ? Math.max(subtitleStyle.paddingBottom, Math.ceil(10 + bottomControlHeight + 40 * controlStyle.scale))
      : subtitleStyle.paddingBottom,
  };


  // Ask for a local file before touching the network.
  if (localDecision === 'pending') {
    return (
      <SafeAreaView
        edges={{right: 'off', top: 'off', left: 'off', bottom: 'off'}}
        style={{flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0A0D14'}}>
        <SystemBars hidden={true} />
        <StatusBar translucent={true} hidden={true} />
        {/* Same back arrow as the main player's top-left control */}
        <SafeAreaView
          style={{position: 'absolute', top: 0, left: 0, padding: 8}}>
          <Back
            showControls={true}
            onBack={() => {
              exitFullScreen();
              navigation.goBack();
            }}
          />
        </SafeAreaView>
        <View
          style={{
            width: '90%',
            maxWidth: 400,
            padding: 24,
            borderRadius: 24,
            backgroundColor: 'rgba(18, 23, 34, 0.90)',
            borderWidth: 1,
            borderColor: 'rgba(245, 243, 238, 0.14)',
            alignItems: 'center',
          }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              backgroundColor: 'rgba(245, 243, 238, 0.08)',
              borderWidth: 1,
              borderColor: 'rgba(245, 243, 238, 0.14)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialIcons name="folder-open" size={34} color={primary} />
          </View>
          <Text
            style={{
              color: '#F5F3EE',
              fontSize: 19,
              fontWeight: '700',
              marginTop: 14,
              textAlign: 'center',
            }}>
            Play a file from this device?
          </Text>
          <Text
            style={{
              color: 'rgba(245, 243, 238, 0.68)',
              fontSize: 13.5,
              marginTop: 6,
              marginBottom: 20,
              textAlign: 'center',
            }}
            numberOfLines={2}>
            {activeEpisode?.title || route.params?.primaryTitle}
          </Text>
          <Pressable
            onPress={handleSelectLocalVideo}
            android_ripple={{color: 'rgba(255,255,255,0.09)', borderless: false}}
            style={{
              backgroundColor: primary,
              borderRadius: 999,
              overflow: 'hidden',
              paddingHorizontal: 24,
              paddingVertical: 13,
              width: '100%',
              alignItems: 'center',
            }}>
            <Text
              style={{
                color: isColorDark(primary) ? '#F5F3EE' : '#1D1B18',
                fontWeight: '700',
                fontSize: 15,
              }}>
              Choose local file
            </Text>
          </Pressable>
          <Pressable
            onPress={markStreamsOnline}
            android_ripple={{color: 'rgba(255,255,255,0.08)', borderless: false}}
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              borderColor: 'rgba(245, 243, 238, 0.24)',
              borderWidth: 1,
              borderRadius: 999,
              overflow: 'hidden',
              paddingHorizontal: 24,
              paddingVertical: 12,
              width: '100%',
              alignItems: 'center',
              marginTop: 10,
            }}>
            <Text style={{color: '#F5F3EE', fontWeight: '600', fontSize: 15}}>
              Stream online instead
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Show loading state
  if (
    streamLoading &&
    !isRemoteActive &&
    !isCasting &&
    !isLocalOrDownloadedStream
  ) {
    return (
      <SafeAreaView
        edges={{right: 'off', top: 'off', left: 'off', bottom: 'off'}}
        style={{flex: 1, backgroundColor: '#06080D'}}>
        <SystemBars hidden={true} />
        <StatusBar translucent={true} hidden={true} />
        <Animated.View style={[{flex: 1}, loadingContainerStyle]}>
          <PlayerTitleLoader
            imdbLogo={resolvedImdb.logo}
            imdbTitle={resolvedImdb.title}
            subtitle={activeEpisode?.title || route.params?.secondaryTitle}
            backdropUri={hourglassArtwork}
            sandColor={hourglassSandColor}
            statusLabel="Loading stream..."
          />
        </Animated.View>
      </SafeAreaView>
    );
  }

  // Show error state
  if (
    streamError &&
    !isRemoteActive &&
    !isCasting &&
    !isLocalOrDownloadedStream
  ) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#0A0D14',
          paddingHorizontal: 24,
        }}>
        <SystemBars hidden={true} />
        <StatusBar translucent={true} hidden={true} />
        <View
          style={{
            width: '100%',
            maxWidth: 380,
            padding: 24,
            borderRadius: 24,
            backgroundColor: 'rgba(18, 23, 34, 0.92)',
            borderWidth: 1,
            borderColor: 'rgba(239, 68, 68, 0.35)',
            alignItems: 'center',
          }}>
          <MaterialIcons name="error-outline" size={38} color="#F87171" />
          <Text
            style={{
              color: '#F5F3EE',
              fontSize: 17,
              fontWeight: '700',
              textAlign: 'center',
              marginTop: 12,
              marginBottom: 6,
            }}>
            Failed to load stream
          </Text>
          <Text
            style={{
              color: 'rgba(245, 243, 238, 0.65)',
              fontSize: 13,
              textAlign: 'center',
              marginBottom: 20,
            }}>
            Please check your connection or try another source.
          </Text>
          <TVFocusable
            hasTVPreferredFocus={true}
            focusBorderColor="#ffffff"
            focusScale={1.06}
            borderRadius={999}
            style={{
              backgroundColor: '#DC2626',
              paddingHorizontal: 28,
              paddingVertical: 12,
              borderRadius: 999,
            }}
            onPress={() => {
              exitFullScreen();
              navigation.goBack();
            }}>
            <Text style={{color: '#ffffff', fontWeight: '700', fontSize: 15}}>
              Go Back
            </Text>
          </TVFocusable>
        </View>
      </SafeAreaView>
    );
  }

  const portraitPlayback = playerIsPortrait && !isRemoteActive;
  const currentStreamIndex = Array.isArray(streamData)
    ? streamData.findIndex(
        (s: any) =>
          s === selectedStream || (s?.link && s.link === selectedStream?.link),
      )
    : -1;
  const hasNextServer =
    !playbackError?.exhaustedServers &&
    !route.params.localContent &&
    Array.isArray(streamData) &&
    streamData.length > 0 &&
    (selectedStream?.type === 'local'
      ? true
      : currentStreamIndex >= 0
        ? currentStreamIndex < streamData.length - 1
        : streamData.length > 1);
  const portraitBottomDock = Math.max(22, playerInsets.bottom + 10);
  const actionBottom = portraitPlayback
    ? Math.max(95, Math.ceil(portraitBottomDock + bottomControlHeight + 40 * controlStyle.scale))
    : 95;
  const compactSettingsTab = activeTab === 'speed' || activeTab === 'sleep';
  const nextEpisodeItem = hasNextEpisode
    ? route.params.episodeList[currentEpisodeIndex + 1]
    : undefined;
  return (
    <PlayerViewport portrait={portraitPlayback}>
      <SystemBars hidden={!isRemoteActive && isFullScreen} />
      <StatusBar translucent={true} hidden={!isRemoteActive} />

      {/* Local or Remote player */}
      {isRemoteActive ? (
        <RemotePlayerScreen
          savedSubtitles={savedSubtitles}
          onAddSavedSubtitle={saveSubtitle}
          onRemoveSavedSubtitle={removeSavedSubtitle}
          title={route.params?.primaryTitle}
          subtitle={activeEpisode?.title || route.params?.secondaryTitle}
          poster={route.params?.poster?.poster}
          backdrop={route.params?.poster?.background}
          onBack={() => {
            // Opened from the cast button with nothing connected: back returns to
            // the local player instead of leaving.
            if (
              castRequested &&
              !connectedRemoteDevice &&
              !remoteMediaClient &&
              !(route.params as any)?.alwaysCast &&
              !settingsStorage.isAlwaysCastMode()
            ) {
              setCastRequested(false);
              return;
            }
            useRemoteStore.getState().setActiveCastContext({
              playerParams: {
                ...route.params,
                linkIndex:
                  currentEpisodeIndex >= 0
                    ? currentEpisodeIndex
                    : route.params?.linkIndex,
              },
              activeEpisode,
            });
            useRemoteStore.getState().setMinimizedToBubble(true);
            useRemoteStore.getState().setCastPopupVisible(false);
            navigation.goBack();
          }}
          onStopCasting={() => {
            loadingCastMediaRef.current = '';
            useRemoteStore.getState().setMinimizedToBubble(false);
            remotePlaybackManager.stop().catch(() => {});
            navigation.goBack();
          }}
          onSwitchToPhone={() => {
            const resumeAt = useRemoteStore.getState().currentTime;
            useRemoteStore.getState().setMinimizedToBubble(false);
            setLocalPlaybackOverride(true);
            setCastRequested(false);
            remotePlaybackManager.stop().catch(() => {});
            if (resumeAt > 5) {
              setTimeout(() => {
                playerRef.current?.seek(resumeAt);
              }, 350);
            }
          }}
          preparingText={
            streamLoading
              ? 'Finding servers…'
              : isResolvingStream
                ? 'Preparing stream…'
                : null
          }
          detailText={torrentCastDetail}
          episodes={route.params?.episodeList}
          activeEpisodeIndex={
            currentEpisodeIndex >= 0 ? currentEpisodeIndex : undefined
          }
          onSelectEpisode={index => {
            const ep = route.params?.episodeList?.[index];
            if (ep && ep !== activeEpisode) {
              setActiveEpisode(ep);
              hasSetInitialAudioRef.current = false;
              hasSetInitialTextRef.current = false;
              setShowControls(true);
            }
          }}
          onSelectServer={server => {
            const matchedStream = streamData?.find(
              (s: any) => s.link === server.id || s.link === server.link,
            );
            if (matchedStream) {
              setSelectedStream(matchedStream);
              appliedPersistedLocalVideoRef.current = true;
              if (activeEpisodeKey) {
                clearLocalVideoAssociation(activeEpisodeKey);
              }
            }
          }}
          onSelectAudio={track => {
            remotePlaybackManager
              .switchAudioTrack(track)
              .then(() => {
                setSelectedAudioTrackIndex(track.index);
                setSelectedAudioTrack({
                  type: SelectedTrackType.INDEX,
                  value: String(track.index),
                });
              })
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(error.message || 'Unable to switch audio track', 4000);
              });
          }}
          onSelectSubtitle={sub => {
            remotePlaybackManager
              .setActiveSubtitleTrack(sub?.id)
              .then(() => {
                if (!sub) {
                  setSelectedTextTrackIndex(1000);
                  setSelectedTextTrack({
                    type: SelectedTrackType.INDEX,
                    value: '1000',
                  });
                }
              })
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(
                  error.message || 'Unable to switch subtitle track',
                  4000,
                );
              });
          }}
          onSelectQuality={q => {
            const sourceUrl = /^(https?:|content:|file:|\/)/i.test(q.id)
              ? q.id
              : undefined;
            remotePlaybackManager
              .switchQuality(q, sourceUrl)
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(
                  error.message || 'Unable to change remote quality',
                  4000,
                );
              });
          }}
          skipIntervals={combinedSkips}
          onSkipPress={handleRemoteSkip}
        />
      ) : processedStreamUrl ? (
        <VideoPlayer
          {...videoPlayerProps}
          controlAppearance={controlStyle}
          subtitleStyle={playbackSubtitleStyle}
          nativeVideoViewRef={nativeVideoViewRef}
          externalBufferedFraction={
            isTorrentStream(selectedStream) ? undefined : localBufferedFraction
          }
          headerStatus={torrentHeaderStatus}
          headerRightInset={portraitPlayback ? 0 : toolbarHeaderInset}
          onHeaderLayout={portraitPlayback ? measurePortraitHeader : undefined}
          playbackSuspended={editingControls}
          controlScale={controlStyle.scale}
          seekbarScale={controlStyle.seekbarScale}
          ambientVideoSize={loadedVideoSize}
          ambientDisabled={isCasting}
          ambientConfig={ambientConfig}
          portrait={portraitPlayback}
          hasPreviousEpisode={hasMultipleEpisodes && currentEpisodeIndex > 0}
          hasNextEpisode={hasMultipleEpisodes && hasNextEpisode}
          onPreviousEpisode={hasMultipleEpisodes ? handlePreviousEpisode : undefined}
          onNextEpisode={hasMultipleEpisodes ? handleNextEpisode : undefined}
        />
      ) : (
        <Animated.View style={[{flex: 1}, loadingContainerStyle]}>
          <PlayerTitleLoader
            imdbLogo={resolvedImdb.logo}
            imdbTitle={resolvedImdb.title}
            subtitle={activeEpisode?.title || route.params?.secondaryTitle}
            backdropUri={hourglassArtwork}
            sandColor={hourglassSandColor}
            statusLabel="Preparing stream..."
            serverLabel={selectedStream?.server || 'Change server'}
            serverIcon={selectedPlayerQuality.icon}
            onPressServer={() => {
              setActiveTab('server');
              setShowSettings(true);
            }}
          />
        </Animated.View>
      )}

      {isTV &&
        !isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        !showSettings &&
        !showEpisodeSidebar &&
        !autoNextVisible &&
        !showControls && (
          <Pressable
            ref={videoSurfaceTVRef}
            accessibilityRole="button"
            accessibilityLabel="Video. Select to show controls. Left and right skip ten seconds."
            hasTVPreferredFocus
            focusable
            isTVSelectable
            onPress={showTVControls}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 40,
            }}
          />
        )}

      {isTV &&
        !isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        !showSettings &&
        !showEpisodeSidebar &&
        showControls && (
          <>
            <TVFocusPressable
              ref={playPauseTVRef}
              focusRadius={40 * controlStyle.scale}
              focusWidth={3}
              onLayout={() =>
                setPlayPauseTVHandle(findNodeHandle(playPauseTVRef.current))
              }
              nextFocusLeft={playPauseTVHandle ?? undefined}
              nextFocusRight={playPauseTVHandle ?? undefined}
              nextFocusUp={topControlTVHandle ?? undefined}
              nextFocusDown={timelineFocusHandle ?? undefined}
              accessibilityRole="button"
              accessibilityLabel={isPaused ? 'Play video' : 'Pause video'}
              hasTVPreferredFocus
              {...getTVFocusProps('play_pause')}
              onPress={() => setIsPaused(previous => !previous)}
              style={{
                position: 'absolute',
                alignSelf: 'center',
                top: '40%',
                width: 72 * controlStyle.scale,
                height: 72 * controlStyle.scale,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 40 * controlStyle.scale,
                borderWidth: 3,
                borderColor: 'transparent',
                backgroundColor: 'rgba(0,0,0,0.45)',
                zIndex: 65,
              }}>
              <MaterialIcons
                name={isPaused ? 'play-arrow' : 'pause'}
                size={44 * controlStyle.scale}
                color="white"
              />
            </TVFocusPressable>
            <TVFocusPressable
              ref={timelineRef}
              focusWidth={2}
              onLayout={() =>
                setTimelineFocusHandle(findNodeHandle(timelineRef.current))
              }
              nextFocusLeft={timelineFocusHandle ?? undefined}
              nextFocusRight={timelineFocusHandle ?? undefined}
              nextFocusUp={playPauseTVHandle ?? undefined}
              nextFocusDown={bottomControlTVHandle ?? undefined}
              accessibilityRole="adjustable"
              accessibilityLabel={playbackWindow.isLive ? (playbackWindow.canSeek ? "Live DVR timeline. Left and right preview, select seeks or returns to live." : "LIVE. Seeking unavailable.") : "Video timeline. Left and right preview, select seeks, back cancels."}
              accessibilityValue={{
                text: playbackWindow.isLive ? liveTimeLabel(scrubPosition ?? currentPlaybackTime, playbackWindow) : `${formatTVTimelineTime(scrubPosition ?? currentPlaybackTime)} of ${
                  videoPositionRef.current.duration > 0
                    ? (showTimeRemaining
                        ? `-${formatTVTimelineTime(Math.max(0, videoPositionRef.current.duration - (scrubPosition ?? currentPlaybackTime)))} remaining`
                        : `${formatTVTimelineTime(videoPositionRef.current.duration)} total`)
                    : 'unknown duration'
                }`,
              }}
              {...getTVFocusProps('timeline')}
              onPress={handleTimelinePress}
              style={{
                position: 'absolute',
                left: '10%',
                right: '10%',
                bottom: 62 * controlStyle.scale,
                padding: 12,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: 'transparent',
                backgroundColor: 'rgba(20,20,20,0.65)',
                zIndex: 65,
              }}>
              <View
                style={{
                  height: 5 * controlStyle.scale * controlStyle.seekbarScale,
                  borderRadius: 3 * controlStyle.scale * controlStyle.seekbarScale,
                  backgroundColor: 'rgba(255,255,255,0.35)',
                }}>
                <View
                  style={{
                    width: `${
                      videoPositionRef.current.duration > 0
                        ? Math.min(
                            100,
                            Math.max(
                              0,
                              (100 * (scrubPosition ?? currentPlaybackTime)) /
                                videoPositionRef.current.duration,
                            ),
                          )
                        : 0
                    }%`,
                    height: 5 * controlStyle.scale * controlStyle.seekbarScale,
                    borderRadius: 3 * controlStyle.scale * controlStyle.seekbarScale,
                    backgroundColor: primary,
                  }}
                />
              </View>
              {!playbackWindow.isLive && (
              <Text style={{color: 'white', fontSize: 14 * controlStyle.scale, marginTop: 6, textAlign: 'center'}}>
                {playbackWindow.isLive ? liveTimeLabel(scrubPosition ?? currentPlaybackTime, playbackWindow) : formatTVTimelineTime(scrubPosition ?? currentPlaybackTime)} /{' '}
                {playbackWindow.isLive ? (playbackWindow.canSeek ? 'Go Live' : 'LIVE') : videoPositionRef.current.duration > 0
                  ? (showTimeRemaining
                      ? `-${formatTVTimelineTime(Math.max(0, videoPositionRef.current.duration - (scrubPosition ?? currentPlaybackTime)))}`
                      : formatTVTimelineTime(videoPositionRef.current.duration))
                  : '--:--'}
                {scrubPosition !== null
                  ? '  •  Select to seek · Back to cancel'
                  : ''}
              </Text>
              )}
            </TVFocusPressable>
          </>
        )}

      {/* Full-screen overlay to detect taps when locked */}
      {!isCasting && isPlayerLocked && (
        <TouchableOpacity
          activeOpacity={1}
          onPress={handleLockedScreenTap}
          className="absolute top-0 left-0 right-0 bottom-0 z-40 bg-transparent"
        />
      )}

      {/* Lock unlock capsule separated from toolbar animated view so toggling lock never remounts */}
      {!isCasting && isPlayerLocked && (
        <Animated.View
          style={[
            lockButtonStyle,
            portraitPlayback && {top: portraitToolbarTop, right: 12},
            (streamLoading || editingControls) && {display: 'none'},
          ]}
          className="absolute top-3 right-5 z-50"
          pointerEvents={!streamLoading && !editingControls && showUnlockButton && !showSettings && !showEpisodeSidebar ? 'box-none' : 'none'}>
          <TouchableOpacity
            onPress={togglePlayerLock}
            accessibilityRole="button"
            accessibilityLabel="Unlock player"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: 'rgba(12, 15, 22, 0.76)',
              borderWidth: 1,
              borderColor: 'rgba(245, 243, 238, 0.22)',
            }}>
            <MaterialCommunityIcons name="lock-outline" color={primary} size={20 * controlStyle.scale} />
            <Text style={{color: '#F5F3EE', fontSize: 12, fontWeight: '700'}}>
              Tap to unlock
            </Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Configurable toolbar controls. Drag handlers exist only in the editor. */}
      {!isCasting && (
        <NativeAnimated.View
          style={[
            controlsTopStyle,
            controlsOpacityStyle,
            portraitPlayback
              ? {top: portraitToolbarTop, right: Math.max(12, playerInsets.right + 8)}
              : {
                  top: Math.max(12, playerInsets.top + 8),
                  right: Math.max(20, Math.max(0, playerInsets.left, playerInsets.right) + 12),
                },
            (streamLoading || editingControls || isPlayerLocked) && {display: 'none'},
          ]}
          className="absolute z-50"
          pointerEvents={!streamLoading && !editingControls && !isPlayerLocked && showControls && !showSettings && !showEpisodeSidebar ? 'box-none' : 'none'}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              {playbackWindow.isLive && (
                <TVFocusPressable
                  {...getTVFocusProps('live')}
                  disabled={!playbackWindow.canSeek}
                  accessibilityRole={playbackWindow.canSeek ? 'button' : 'text'}
                  accessibilityLabel={playbackWindow.canSeek ? 'Live stream. Go Live' : 'Live stream'}
                  onPress={() => {
                    const window = playbackWindowRef.current;
                    if (!window.canSeek) return;
                    playerRef.current?.seek(window.liveEdge);
                    setIsPaused(false);
                    setShowControls(true);
                  }}
                  onLayout={event => setLiveBadgeWidth(event.nativeEvent.layout.width + 20 * controlStyle.scale)}
                  style={{...topControlPillStyle(controlStyle.scale), paddingHorizontal: 16,
                    marginRight: 20 * controlStyle.scale,
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: `rgba(0,0,0,${controlStyle.backgroundOpacity})`}}>
                  <View style={{width: 6 * controlStyle.scale, height: 6 * controlStyle.scale,
                    borderRadius: 3 * controlStyle.scale, backgroundColor: '#ef4444', marginRight: 5 * controlStyle.scale}} />
                  <Text allowFontScaling={false} style={{color: '#fff', fontSize: 12 * controlStyle.scale,
                    lineHeight: 16 * controlStyle.scale, includeFontPadding: false, fontWeight: '700'}}>LIVE</Text>
                </TVFocusPressable>
              )}
              <HdrBadge videoView={nativeVideoViewRef} source={String(videoPlayerProps.source?.uri || '')}
                suspended={streamLoading || editingControls || isPlayerLocked} scale={controlStyle.scale} backgroundOpacity={controlStyle.backgroundOpacity}
                onWidthChange={setHdrWidth} onInteract={() => setShowControls(true)} />
              {showQuickRotatePill && (
                <TouchableOpacity
                  onPress={() => {
                    const next = playerIsPortrait ? 'landscape' : 'portrait_up';
                    settingsStorage.setPlayerManualOrientation(next);
                    setManualOrientation(next);
                    setShowControls(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={playerIsPortrait ? 'Rotate to landscape' : 'Rotate to portrait'}
                  style={{
                    ...topControlPillStyle(controlStyle.scale),
                    paddingHorizontal: 8 * controlStyle.scale,
                    marginRight: 10 * controlStyle.scale,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: `rgba(0,0,0,${controlStyle.backgroundOpacity})`,
                    borderWidth: controlStyle.backgroundOpacity > 0 ? 1 : 0,
                    borderColor: 'rgba(245, 243, 238, 0.16)',
                  }}>
                  <MaterialCommunityIcons
                    name={playerIsPortrait ? 'phone-rotate-landscape' : 'phone-rotate-portrait'}
                    size={22 * controlStyle.scale}
                    color={BOTTOM_CONTROL_ICON_COLOR}
                  />
                </TouchableOpacity>
              )}
            {toolbarControls.some(control => control.visible) ? (
                <PlayerControlBar ids={fittedControlLayout.top} controls={toolbarControls} top portrait={portraitPlayback}
                  nextFocusDown={playPauseTVHandle ?? undefined}
                  onEntryHandle={setTopControlTVHandle}
                  onEdit={openControlEditor} appearance={controlStyle} getTVFocusProps={getTVFocusProps} />
            ) : (
              <EditControlsButton {...getTVFocusProps('edit_controls')} accessibilityRole="button" accessibilityLabel="Edit player controls" onPress={openControlEditor}
                className="p-2 items-center justify-center rounded-full">
                <MaterialCommunityIcons name="tune" size={24 * controlStyle.scale} color={BOTTOM_CONTROL_ICON_COLOR} />
              </EditControlsButton>
            )}
            </View>
        </NativeAnimated.View>
      )}
      {!isCasting && !isPlayerLocked && !showSettings && !showEpisodeSidebar && !editingControls && (
        <NativeAnimated.View pointerEvents={showControls ? 'auto' : 'none'}
          onLayout={event => setBottomControlHeight(event.nativeEvent.layout.height)}
          style={[
            controlsStyle,
            {
              left: portraitPlayback
                ? Math.max(8, playerInsets.left)
                : Math.max(28, Math.max(0, playerInsets.left, playerInsets.right) + 12),
              right: portraitPlayback
                ? Math.max(8, playerInsets.right)
                : Math.max(28, Math.max(0, playerInsets.left, playerInsets.right) + 12),
              bottom: portraitPlayback
                ? portraitBottomDock
                : Math.max(10, playerInsets.bottom + 4),
            },
          ]} className="absolute">
          <PlayerBottomControlBar left={fittedControlLayout.bottom} right={fittedControlLayout.bottomRight} controls={toolbarControls}
            nextFocusUp={timelineFocusHandle ?? undefined}
            onEntryHandle={setBottomControlTVHandle}
            onEdit={openControlEditor} appearance={controlStyle} getTVFocusProps={getTVFocusProps} />
        </NativeAnimated.View>
      )}
      {showMoreControls && !editingControls && (
        <PlayerMoreMenu controls={moreControls} appearance={controlStyle} color={primary} onClose={() => {setShowMoreControls(false); setShowControls(true);}} />
      )}
      {editingControls && (
        <PlayerControlEditor layout={controlLayout} controls={editorControls} color={primary} hiddenControls={hiddenControls} appearance={controlStyle}
          onHaptic={handleControlHaptic}
          onClose={closeControlEditor} onSave={saveControlLayout} />
      )}

      {/* Floating Skip Button (Intro/Outro/Recap) */}
      {activeSkip && !isCasting && !streamLoading && !isPlayerLocked && (
        <NativeAnimated.View
          pointerEvents={showControls ? 'auto' : 'none'}
          style={[
            controlsOpacityStyle,
            {
              position: 'absolute',
              bottom: actionBottom,
              right: 28,
              zIndex: 65,
            },
          ]}>
          <SkipButton
            label={
              activeSkip.title
                ? activeSkip.title.toLowerCase().startsWith('skip')
                  ? activeSkip.title
                  : `Skip ${activeSkip.title}`
                : 'Skip Intro'
            }
            focusColor={colors.primary}
            // The button fades out with the controls. On TV it must not
            // stay focusable while invisible.
            focusable={!isTV || showControls}
            onPress={handleSkip}
          />
        </NativeAnimated.View>
      )}

      {autoNextVisible && !isCasting && !streamLoading && (
        <View style={{position: 'absolute', bottom: actionBottom, right: 28, zIndex: 70}}>
          <AutoNextOverlay
            seconds={AUTO_NEXT_COUNTDOWN_SECONDS}
            focusColor={primary}
            nextTitle={nextEpisodeItem?.title}
            posterUri={getValidImageUri(
              nextEpisodeItem?.image ||
                (nextEpisodeItem as any)?.poster ||
                route.params?.poster?.poster ||
                route.params?.poster?.background,
            )}
            onPlayNow={() => {
              setAutoNextVisible(false);
              handleNextEpisode();
            }}
            onCancel={() => setAutoNextVisible(false)}
          />
        </View>
      )}

      {/* Toast message */}
      <Animated.View
        style={[toastStyle]}
        pointerEvents="none"
        className="absolute w-full top-12 justify-center items-center px-2">
        <View
          style={{
            backgroundColor: 'rgba(12, 15, 22, 0.86)',
            borderColor: 'rgba(245, 243, 238, 0.16)',
            borderWidth: 1,
            borderRadius: 999,
            paddingHorizontal: 14,
            paddingVertical: 7,
          }}>
          <Text style={{color: '#F5F3EE', fontSize: 13.5, fontWeight: '600'}}>
            {toastMessage}
          </Text>
        </View>
      </Animated.View>

      {/* Unified Tabbed Settings Modal */}
      {!isCasting && !streamLoading && !isPlayerLocked && showSettings && (
        <PlayerSettingsLayer onClose={() => setShowSettings(false)}>
          <TVFocusGuide
            trapFocusLeft
            trapFocusRight
            trapFocusUp
            trapFocusDown
            style={{flex: 1}}>
            <Pressable
              focusable={false}
              isTVSelectable={false}
              style={{
                flex: 1,
                backgroundColor: playerIsLight
                  ? 'rgba(18, 16, 13, 0.42)'
                  : 'rgba(0, 0, 0, 0.56)',
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: portraitPlayback ? 14 : 24,
                paddingVertical: 16,
              }}
              onPress={() => setShowSettings(false)}>
              {/* Centered floating popup window for Audio / Subtitles / Speed / Server / Sleep */}
              <AnimatedPressable
                entering={ZoomIn.duration(200)}
                focusable={false}
                isTVSelectable={false}
                style={{
                  width: portraitPlayback ? '100%' : compactSettingsTab ? 540 : 660,
                  maxWidth: portraitPlayback ? 460 : '92%',
                  maxHeight: '88%',
                  height: compactSettingsTab
                    ? portraitPlayback
                      ? 305
                      : 290
                    : portraitPlayback
                      ? Math.min(440, playerHeight * 0.56)
                      : Math.min(375, playerHeight * 0.84),
                  borderRadius: 24,
                  overflow: 'hidden',
                  flexDirection: 'column',
                  backgroundColor: 'transparent',
                  borderColor: getLiquidGlassBorderColor(!playerIsLight),
                  borderWidth: StyleSheet.hairlineWidth,
                  shadowColor: '#000',
                  shadowOpacity: 0.46,
                  shadowRadius: 24,
                  elevation: 24,
                }}
                onPress={e => e.stopPropagation()}>
                <LiquidGlassBackdrop
                  variant="modal"
                  isDark={!playerIsLight}
                  topRimInset={22}
                />
                {!isTV && Platform.OS === 'ios' && (
                  <BlurView
                    tint={playerIsLight ? 'light' : 'dark'}
                    intensity={72}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                    }}
                  />
                )}
                <View
                  style={{
                    flex: 1,
                    backgroundColor: playerIsLight
                      ? 'rgba(246, 241, 234, 0.72)'
                      : 'rgba(13, 17, 25, 0.72)',
                    paddingTop: 10,
                    paddingBottom: 10,
                  }}>
                  {/* Unified Tab & Utility Header */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 14,
                      paddingBottom: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: playerIsLight
                        ? 'rgba(29, 27, 24, 0.10)'
                        : 'rgba(245, 243, 238, 0.10)',
                      gap: 8,
                    }}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingRight: 4,
                      }}
                      style={{flex: 1}}>
                      {(
                        [
                          {id: 'audio' as const, label: 'Audio', icon: 'multitrack-audio' as const},
                          {id: 'subtitle' as const, label: 'Subtitles', icon: 'subtitles' as const},
                          {id: 'server' as const, label: 'Sources', icon: 'dns' as const},
                          {id: 'speed' as const, label: 'Speed', icon: 'speed' as const},
                          ...(showSleepTimer
                            ? [{id: 'sleep' as const, label: 'Sleep', icon: 'bedtime' as const}]
                            : []),
                        ]
                      ).map(tab => {
                        const isSelected = activeTab === tab.id;
                        const activeInk = isColorDark(primary) ? '#F5F3EE' : '#1D1B18';
                        const inactiveInk = playerIsLight
                          ? 'rgba(29, 27, 24, 0.76)'
                          : 'rgba(245, 243, 238, 0.80)';
                        const chipStyle = {
                          flexDirection: 'row' as const,
                          alignItems: 'center' as const,
                          gap: portraitPlayback ? 4 : 5,
                          paddingHorizontal: portraitPlayback ? 9 : 11,
                          paddingVertical: portraitPlayback ? 6 : 7,
                          borderRadius: 999,
                          backgroundColor: isSelected
                            ? primary
                            : playerIsLight
                              ? 'rgba(29, 27, 24, 0.06)'
                              : 'rgba(255, 255, 255, 0.07)',
                          borderWidth: 1,
                          borderColor: isSelected
                            ? primary
                            : playerIsLight
                              ? 'rgba(29, 27, 24, 0.10)'
                              : 'rgba(245, 243, 238, 0.12)',
                        };
                        const chipBody = (
                          <>
                            <MaterialIcons
                              name={tab.icon}
                              size={portraitPlayback ? 14 : 15}
                              color={isSelected ? activeInk : inactiveInk}
                            />
                            <Text
                              style={{
                                fontSize: portraitPlayback ? 11.5 : 12,
                                fontWeight: isSelected ? '700' : '600',
                                color: isSelected ? activeInk : inactiveInk,
                              }}>
                              {tab.label}
                            </Text>
                          </>
                        );
                        if (isTV) {
                          return (
                            <TVFocusable
                              key={tab.id}
                              accessibilityRole="tab"
                              accessibilityLabel={tab.label}
                              accessibilityState={{selected: isSelected}}
                              onPress={() => {
                                setSettingsCloseFocused(false);
                                setActiveTab(tab.id);
                              }}
                              focusBorderColor={primary}
                              borderRadius={999}
                              style={chipStyle}>
                              {chipBody}
                            </TVFocusable>
                          );
                        }
                        return (
                          <Pressable
                            key={tab.id}
                            accessibilityRole="tab"
                            accessibilityLabel={tab.label}
                            accessibilityState={{selected: isSelected}}
                            onPress={() => setActiveTab(tab.id)}
                            style={chipStyle}>
                            {chipBody}
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {hasMultipleEpisodes && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Open episodes"
                        onPress={() => {
                          setShowSettings(false);
                          setShowEpisodeSidebar(true);
                        }}
                        style={{
                          padding: 6,
                          borderRadius: 999,
                          backgroundColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.07)'
                            : 'rgba(255, 255, 255, 0.08)',
                          borderWidth: 1,
                          borderColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.12)'
                            : 'rgba(245, 243, 238, 0.14)',
                        }}>
                        <MaterialCommunityIcons
                          name="playlist-play"
                          size={16}
                          color={playerIsLight ? '#1D1B18' : '#F5F3EE'}
                        />
                      </Pressable>
                    )}

                    {Platform.OS === 'android' && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Switch video decoder, current ${decoderMode}`}
                        onPress={() => {
                          void changeVideoDecoder();
                        }}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.07)'
                            : 'rgba(255, 255, 255, 0.08)',
                          borderWidth: 1,
                          borderColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.12)'
                            : 'rgba(245, 243, 238, 0.14)',
                        }}>
                        <Text
                          style={{
                            color: playerIsLight ? '#1D1B18' : '#F5F3EE',
                            fontSize: 11,
                            fontWeight: '700',
                          }}>
                          {decoderMode === 'hardware' ? 'HW' : 'SW'}
                        </Text>
                      </Pressable>
                    )}

                    {!isTV && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          playerIsPortrait ? 'Rotate to landscape' : 'Rotate to portrait'
                        }
                        onPress={() => {
                          const next = playerIsPortrait ? 'landscape' : 'portrait_up';
                          settingsStorage.setPlayerManualOrientation(next);
                          setManualOrientation(next);
                        }}
                        style={{
                          padding: 6,
                          borderRadius: 999,
                          backgroundColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.07)'
                            : 'rgba(255, 255, 255, 0.08)',
                          borderWidth: 1,
                          borderColor: playerIsLight
                            ? 'rgba(29, 27, 24, 0.12)'
                            : 'rgba(245, 243, 238, 0.14)',
                        }}>
                        <MaterialCommunityIcons
                          name={
                            playerIsPortrait
                              ? 'phone-rotate-landscape'
                              : 'phone-rotate-portrait'
                          }
                          size={16}
                          color={playerIsLight ? '#1D1B18' : '#F5F3EE'}
                        />
                      </Pressable>
                    )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close player settings"
                      focusable={isTV}
                      isTVSelectable={isTV}
                      hasTVPreferredFocus={
                        isTV && activeTab === 'audio' && audioTracks.length === 0
                      }
                      onPress={() => setShowSettings(false)}
                      onFocus={() => setSettingsCloseFocused(true)}
                      onBlur={() => setSettingsCloseFocused(false)}
                      style={{
                        padding: 6,
                        borderWidth: settingsCloseFocused ? 2 : 1,
                        borderColor: settingsCloseFocused
                          ? primary
                          : playerIsLight
                            ? 'rgba(29, 27, 24, 0.14)'
                            : 'rgba(245, 243, 238, 0.16)',
                        borderRadius: 999,
                        backgroundColor: playerIsLight
                          ? 'rgba(29, 27, 24, 0.07)'
                          : 'rgba(255, 255, 255, 0.08)',
                      }}>
                      <MaterialIcons
                        name="close"
                        size={18}
                        color={playerIsLight ? '#1D1B18' : '#F5F3EE'}
                      />
                    </Pressable>
                  </View>

                  <View style={{flex: 1, paddingTop: 6}}>
                    {/* Audio Tab */}
                    {activeTab === 'audio' && (
                      <ScrollView className="w-full h-full px-4">
                        <PlayerDelayControl
                          title="Audio delay"
                          icon="av-timer"
                          laterLabel="Sound plays later"
                          earlierLabel="Sound plays earlier"
                          delayMs={audioDelayMs}
                          accentColor={primary}
                          palette={settingsDelayPalette}
                          onChange={setAudioDelayMs}
                          onTVFocus={() => setSettingsCloseFocused(false)}
                        />
                        {audioTracks.length === 0 && (
                          <View className="flex justify-center items-center py-4">
                            <Text
                              style={{
                                color: playerIsLight
                                  ? 'rgba(29, 27, 24, 0.64)'
                                  : 'rgba(245, 243, 238, 0.66)',
                                fontSize: 12.5,
                              }}>
                              Loading audio tracks...
                            </Text>
                          </View>
                        )}
                        {audioTracks.map((track, i) => (
                          <PlayerMenuRow
                            onTVFocus={() => setSettingsCloseFocused(false)}
                            key={i}
                            ref={
                              i ===
                              (selectedAudioTrackIndex >= 0
                                ? selectedAudioTrackIndex
                                : 0)
                                ? preferredMenuRowRef
                                : undefined
                            }
                            title={languageLabel(track.language, `Audio track ${i + 1}`)}
                            detail={[track.type, track.title]
                              .filter(Boolean)
                              .join(' · ')}
                            selected={selectedAudioTrackIndex === i}
                            hasTVPreferredFocus={
                              selectedAudioTrackIndex === i ||
                              (selectedAudioTrackIndex < 0 && i === 0)
                            }
                            accentColor={primary}
                            isLight={playerIsLight}
                            icon="multitrack-audio"
                            onPress={() => {
                              setSelectedAudioTrack({
                                type: SelectedTrackType.INDEX,
                                value: track.index ?? i,
                              });
                              cacheStorage.setString(
                                'lastAudioTrack',
                                track.language || '',
                              );
                              cacheStorage.setString(
                                'lastAudioTrackTitle',
                                track.title || '',
                              );
                              setSelectedAudioTrackIndex(i);
                              setShowSettings(false);
                            }}
                          />
                        ))}
                      </ScrollView>
                    )}

                    {/* Subtitle Tab */}
                    {activeTab === 'subtitle' && (
                      <FlashList
                        data={textTracks}
                        contentContainerStyle={{paddingHorizontal: 14}}
                        ListHeaderComponent={
                          <View>
                            {selectedTextTrackIndex !== 1000 ? (
                              <PlayerDelayControl
                                title="Subtitle delay"
                                icon="closed-caption"
                                laterLabel="Text shows later"
                                earlierLabel="Text shows earlier"
                                delayMs={subtitleDelayMs}
                                accentColor={primary}
                                palette={settingsDelayPalette}
                                onChange={setSubtitleDelayMs}
                                onTVFocus={() => setSettingsCloseFocused(false)}
                              />
                            ) : null}
                            <PlayerMenuRow
                              onTVFocus={() => setSettingsCloseFocused(false)}
                              ref={
                                selectedTextTrackIndex === 1000
                                  ? preferredMenuRowRef
                                  : undefined
                              }
                              title="Disabled"
                              selected={selectedTextTrackIndex === 1000}
                              hasTVPreferredFocus={selectedTextTrackIndex === 1000}
                              accentColor={primary}
                              isLight={playerIsLight}
                              icon="subtitles-off"
                              onPress={() => {
                                setSelectedTextTrack({
                                  type: SelectedTrackType.DISABLED,
                                });
                                setSelectedTextTrackIndex(1000);
                                cacheStorage.setString('lastTextTrack', '__disabled__');
                                setShowSettings(false);
                              }}
                            />
                          </View>
                        }
                        ListFooterComponent={
                          <>
                            {savedSubtitles.filter(saved => !textTracks.some(track => findSavedSubtitle(track, [saved]))).map(saved => (
                              <RemovableSubtitleRow key={saved.id} title={saved.title}
                                onTVFocus={() => setSettingsCloseFocused(false)}
                                onRemove={() => {void removeSavedSubtitle(saved.id).catch(error => setToast(error.message, 4000));}}>
                                <PlayerMenuRow title={languageLabel(saved.language, 'Unknown')} detail={`${saved.title} · Saved`}
                                  icon="subtitles" accentColor={primary} isLight={playerIsLight} onTVFocus={() => setSettingsCloseFocused(false)}
                                  onPress={() => {
                                    setSelectedTextTrack({type: SelectedTrackType.TITLE, value: savedSubtitleLabel(saved.id)});
                                    setShowSettings(false);
                                  }} />
                              </RemovableSubtitleRow>
                            ))}
                            <PlayerMenuRow
                              onTVFocus={() => setSettingsCloseFocused(false)}
                              title="Add external file"
                              accentColor={primary}
                              isLight={playerIsLight}
                              icon="add"
                              onPress={async () => {
                                try {
                                  const res = await DocumentPicker.getDocumentAsync(
                                    {
                                      type: [
                                        'text/vtt',
                                        'application/x-subrip',
                                        'text/srt',
                                        'application/ttml+xml',
                                      ],
                                      multiple: false,
                                      copyToCacheDirectory: true,
                                    },
                                  );

                                  if (!res.canceled && res.assets?.[0]) {
                                    const asset = res.assets[0];
                                    let trackType = asset.mimeType as any;
                                    const fileName = (
                                      asset.name || ''
                                    ).toLowerCase();
                                    if (
                                      !trackType ||
                                      trackType === 'application/octet-stream' ||
                                      trackType === 'text/plain'
                                    ) {
                                      if (fileName.endsWith('.vtt')) {
                                        trackType = 'text/vtt';
                                      } else if (
                                        fileName.endsWith('.ttml') ||
                                        fileName.endsWith('.xml') ||
                                        fileName.endsWith('.dfxp')
                                      ) {
                                        trackType = 'application/ttml+xml';
                                      } else {
                                        trackType = 'application/x-subrip';
                                      }
                                    }

                                    const track = {
                                      type: trackType,
                                      title: asset.name || 'External Subtitle',
                                      language: 'und',
                                      uri: asset.uri,
                                    };
                                    await saveSubtitle(track, 'file');
                                  }
                                } catch (err) {
                                  setToast(err instanceof Error ? err.message : 'Could not save subtitle', 4000);
                                }
                              }}
                            />
                            <SearchSubtitles
                              searchQuery={searchQuery}
                              setSearchQuery={setSearchQuery}
                              onAddSubtitle={track => {
                                void saveSubtitle(track, 'search').catch(error => setToast(error.message || 'Could not save subtitle', 4000));
                              }}
                            />
                          </>
                        }
                        renderItem={({item: track}) => {
                          const saved = findSavedSubtitle(track, savedSubtitles);
                          return <RemovableSubtitleRow title={saved?.title || ''}
                            onTVFocus={() => setSettingsCloseFocused(false)}
                            onRemove={saved ? () => {
                              if (selectedTextTrackIndex === track.index) {
                                setSelectedTextTrack({type: SelectedTrackType.DISABLED});
                                setSelectedTextTrackIndex(1000);
                              } else if (selectedTextTrackIndex !== 1000) {
                                const current = textTracks.find(item => item.index === selectedTextTrackIndex);
                                if (current?.title) setSelectedTextTrack({type: SelectedTrackType.TITLE, value: current.title});
                                if (track.index < selectedTextTrackIndex) setSelectedTextTrackIndex(selectedTextTrackIndex - 1);
                              }
                              void removeSavedSubtitle(saved.id).catch(error => setToast(error.message, 4000));
                            } : undefined}>
                          <PlayerMenuRow
                            onTVFocus={() => setSettingsCloseFocused(false)}
                            ref={
                              selectedTextTrackIndex === track.index
                                ? preferredMenuRowRef
                                : undefined
                            }
                            title={languageLabel(track.language, 'Unknown')}
                            detail={[saved ? (saved.origin === 'search' ? 'Saved search' : 'Saved file') : track.type, saved?.title || track.title]
                              .filter(Boolean)
                              .join(' · ')}
                            selected={selectedTextTrackIndex === track.index}
                            hasTVPreferredFocus={
                              selectedTextTrackIndex === track.index
                            }
                            accentColor={primary}
                            isLight={playerIsLight}
                            icon="subtitles"
                            onPress={() => {
                              setSelectedTextTrack({
                                type: SelectedTrackType.INDEX,
                                value: String(track.index),
                              });
                              setSelectedTextTrackIndex(track.index);
                              cacheStorage.setString(
                                'lastTextTrack',
                                track.language || track.title || '',
                              );
                              setShowSettings(false);
                            }}
                          />
                          </RemovableSubtitleRow>;
                        }}
                      />
                    )}

                    {/* Server Tab */}
                    {activeTab === 'server' && (
                      <PlayerSourceMenu
                        streams={streamData}
                        selectedUrl={selectedStream.link}
                        isLocal={selectedStream.type === 'local'}
                        videoTracks={videoTracks}
                        selectedQualityIndex={selectedQualityIndex}
                        activeResolution={selectedPlayerQuality.height ? selectedPlayerQuality.label : undefined}
                        videoLoaded={Boolean(loadedVideoSize)}
                        loading={streamLoading}
                        accentColor={primary}
                        isLight={playerIsLight}
                        portrait={portraitPlayback}
                        preferredRef={preferredMenuRowRef}
                        getQualityIcon={getQualityIconName}
                        onSelectStream={handleSelectMenuStream}
                        onSelectQuality={handleSelectMenuQuality}
                        onSelectLocal={handleSelectLocalVideo}
                        onTVFocus={handleSettingsMenuFocus}
                      />
                    )}

                    {/* Speed Tab */}
                    {activeTab === 'speed' && (
                      <PlayerSpeedControl
                        ref={preferredMenuRowRef}
                        value={playbackRate}
                        accentColor={primary}
                        isLight={playerIsLight}
                        onChange={selectPlaybackRate}
                        onTVFocus={() => setSettingsCloseFocused(false)}
                      />
                    )}

                    {/* Sleep Tab */}
                    {activeTab === 'sleep' && (
                      <PlayerSleepControl
                        ref={preferredMenuRowRef}
                        timer={sleepTimer}
                        minutesLeft={sleepMinutesLeft}
                        accentColor={primary}
                        isLight={playerIsLight}
                        onSelect={selectSleepOption}
                        onAdjust={adjustSleepMinutes}
                        onTVFocus={() => setSettingsCloseFocused(false)}
                      />
                    )}
                  </View>
                </View>
              </AnimatedPressable>
            </Pressable>
          </TVFocusGuide>
        </PlayerSettingsLayer>
      )}

      {/* Episode Sidebar Drawer */}
      {!isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        hasMultipleEpisodes && (
          <>
            {/* Backdrop */}
            <Animated.View
              style={[
                sidebarBackdropStyle,
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: playerIsLight
                    ? 'rgba(18, 16, 13, 0.42)'
                    : 'rgba(0, 0, 0, 0.62)',
                  zIndex: 90,
                },
              ]}
              pointerEvents={showEpisodeSidebar ? 'auto' : 'none'}
              onTouchEnd={() => setShowEpisodeSidebar(false)}
            />

            {/* Drawer Container */}
            <Animated.View
              style={[
                sidebarDrawerStyle,
                {
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: 370,
                  maxWidth: portraitPlayback ? '94%' : '82%',
                  borderTopLeftRadius: 24,
                  borderBottomLeftRadius: 24,
                  overflow: 'hidden',
                  backgroundColor: playerIsLight
                    ? 'rgba(246, 241, 234, 0.94)'
                    : 'rgba(13, 17, 25, 0.94)',
                  borderLeftWidth: 1,
                  borderColor: playerIsLight
                    ? 'rgba(29, 27, 24, 0.14)'
                    : 'rgba(245, 243, 238, 0.14)',
                  zIndex: 100,
                  elevation: 24,
                  shadowColor: '#000',
                  shadowOpacity: 0.5,
                  shadowRadius: 20,
                },
              ]}
              pointerEvents={showEpisodeSidebar ? 'auto' : 'none'}>
              {!isTV && Platform.OS === 'ios' && (
                <BlurView
                  tint={playerIsLight ? 'light' : 'dark'}
                  intensity={72}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                  }}
                />
              )}
              <TVFocusGuide
                key={showEpisodeSidebar ? 'episode-open' : 'episode-closed'}
                autoFocus={showEpisodeSidebar}
                trapFocusLeft={showEpisodeSidebar}
                trapFocusRight={showEpisodeSidebar}
                trapFocusUp={showEpisodeSidebar}
                trapFocusDown={showEpisodeSidebar}
                style={{
                  flex: 1,
                  backgroundColor: playerIsLight
                    ? 'rgba(246, 241, 234, 0.72)'
                    : 'rgba(13, 17, 25, 0.72)',
                }}>
                {/* Header */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    borderBottomWidth: 1,
                    borderBottomColor: playerIsLight
                      ? 'rgba(29, 27, 24, 0.10)'
                      : 'rgba(245, 243, 238, 0.10)',
                  }}>
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingRight: 8,
                    }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 12,
                        backgroundColor: playerIsLight
                          ? 'rgba(29, 27, 24, 0.08)'
                          : 'rgba(255, 255, 255, 0.08)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <MaterialCommunityIcons
                        name="playlist-play"
                        size={20}
                        color={primary}
                      />
                    </View>
                    <View style={{flex: 1}}>
                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: playerIsLight ? '#1D1B18' : '#F5F3EE',
                            fontSize: 15,
                            fontWeight: '700',
                            flexShrink: 1,
                          }}>
                          {route.params?.primaryTitle || 'Episodes'}
                        </Text>
                        <View
                          style={{
                            backgroundColor: playerIsLight
                              ? 'rgba(29, 27, 24, 0.09)'
                              : 'rgba(255, 255, 255, 0.12)',
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 999,
                          }}>
                          <Text
                            style={{
                              color: playerIsLight
                                ? 'rgba(29, 27, 24, 0.72)'
                                : 'rgba(245, 243, 238, 0.78)',
                              fontSize: 11,
                              fontWeight: '700',
                            }}>
                            {route.params?.episodeList?.length || 0}
                          </Text>
                        </View>
                      </View>
                      {Boolean(route.params?.secondaryTitle) && (
                        <Text
                          numberOfLines={1}
                          style={{
                            color: playerIsLight
                              ? 'rgba(29, 27, 24, 0.58)'
                              : 'rgba(245, 243, 238, 0.58)',
                            fontSize: 11.5,
                            marginTop: 1,
                          }}>
                          {route.params?.secondaryTitle}
                        </Text>
                      )}
                    </View>
                  </View>
                  {isTV ? (
                    <TVFocusable
                      accessibilityRole="button"
                      accessibilityLabel="Close episodes"
                      disabled={!showEpisodeSidebar}
                      onPress={() => setShowEpisodeSidebar(false)}
                      focusScale={1}
                      borderRadius={20}
                      style={{
                        padding: 8,
                        borderRadius: 20,
                        backgroundColor: playerIsLight
                          ? 'rgba(29, 27, 24, 0.08)'
                          : 'rgba(255, 255, 255, 0.08)',
                      }}>
                      <MaterialIcons
                        name="close"
                        size={19}
                        color={playerIsLight ? '#1D1B18' : '#F5F3EE'}
                      />
                    </TVFocusable>
                  ) : (
                    <Pressable
                      onPress={() => setShowEpisodeSidebar(false)}
                      hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
                      style={{
                        padding: 6,
                        borderRadius: 999,
                        backgroundColor: playerIsLight
                          ? 'rgba(29, 27, 24, 0.08)'
                          : 'rgba(255, 255, 255, 0.08)',
                      }}>
                      <MaterialIcons
                        name="close"
                        size={19}
                        color={playerIsLight ? '#1D1B18' : '#F5F3EE'}
                      />
                    </Pressable>
                  )}
                </View>

                {/* Episode List */}
                <FlatList
                  ref={episodeListRef}
                  data={route.params?.episodeList || []}
                  keyExtractor={(item, index) =>
                    item?.id || item?.link || item?.sourceLink || String(index)
                  }
                  initialNumToRender={10}
                  maxToRenderPerBatch={10}
                  windowSize={5}
                  contentContainerStyle={{
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                  }}
                  getItemLayout={(_data, index) => ({
                    length: 80,
                    offset: 80 * index,
                    index,
                  })}
                  renderItem={({item: ep, index}) => {
                    const isActive =
                      (activeEpisode?.id &&
                        ep?.id &&
                        activeEpisode.id === ep.id) ||
                      (activeEpisode?.link &&
                        ep?.link &&
                        activeEpisode.link === ep.link) ||
                      (activeEpisode?.sourceLink &&
                        ep?.sourceLink &&
                        activeEpisode.sourceLink === ep.sourceLink) ||
                      activeEpisode === ep;
                    const epNum = index + 1;
                    const epTitle = ep?.title || `Episode ${epNum}`;
                    const epDesc = ep?.description?.trim();
                    const rawImage =
                      ep?.image || ep?.poster || (ep as any)?.still_path;
                    const imageUri = getValidImageUri(rawImage);
                    const cached = readCachedProgress(ep?.link);
                    const progressRatio =
                      cached.duration > 0
                        ? cached.position / cached.duration
                        : 0;

                    return (
                      <SidebarEpisodeRow
                        episode={ep}
                        index={index}
                        title={epTitle}
                        description={epDesc}
                        imageUri={imageUri}
                        isActive={isActive}
                        isFocusable={showEpisodeSidebar}
                        primaryColor={primary}
                        isLight={playerIsLight}
                        progressRatio={progressRatio}
                        onSelect={() => {
                          if (!isActive) {
                            setActiveEpisode(ep);
                            hasSetInitialAudioRef.current = false;
                            hasSetInitialTextRef.current = false;
                            setShowControls(true);
                          }
                          setShowEpisodeSidebar(false);
                        }}
                      />
                    );
                  }}
                />
              </TVFocusGuide>
            </Animated.View>
          </>
        )}
      {!isRemoteActive && playbackError ? (
        <PlayerErrorOverlay
          error={playbackError}
          primaryColor={primary}
          hasNextServer={hasNextServer}
          isTV={isTV}
          onSwitchDecoder={
            Platform.OS === 'android' &&
            playbackError.title === 'Video Decoding Failed'
              ? () => {
                  setPlaybackError(null);
                  void changeVideoDecoder();
                }
              : undefined
          }
          switchDecoderLabel={
            decoderMode === 'hardware'
              ? 'Switch to SW decoder'
              : 'Switch to HW decoder'
          }
          onTryNextServer={() => {
            setPlaybackError(null);
            if (!switchToNextStream()) {
              ToastAndroid.show('No next server available', ToastAndroid.SHORT);
            }
          }}
          onRetry={() => {
            const failedLocalSession = localBufferSessionRef.current;
      if (failedLocalSession) {
        localBufferSessionRef.current = null;
        setLocalBufferSessionId(null);
        setLocalPlayableUri('');
        setLocalBufferedFraction(0);
        remoteDeliveryService.cleanupSession(failedLocalSession).catch(() => {});
        return;
      }

      const stream = selectedStreamRef.current;
            const position = videoPositionRef.current.position;
            keepPosition(position);
            setPlaybackError(null);
            setReloadStart(prev => ({
              stream,
              ms: getReloadStartMs(
                position,
                prev?.stream === stream ? prev.ms : undefined,
              ),
            }));
          }}
          onGoBack={() => {
            setPlaybackError(null);
            exitFullScreen();
            navigation.goBack();
          }}
        />
      ) : null}
    </PlayerViewport>
  );
};

// The pill is styled on an inner View driven by plain state, so its shape
// does not depend on a Pressable style function being applied.
const SkipButton = ({
  label,
  focusColor,
  focusable,
  onPress,
}: {
  label: string;
  focusColor: string;
  focusable: boolean;
  onPress: () => void;
}) => {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      focusable={focusable}
      isTVSelectable={focusable}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          backgroundColor:
            !isTV && focused ? focusColor : 'rgba(14, 18, 28, 0.78)',
          borderColor: focused ? '#F5F3EE' : 'rgba(245, 243, 238, 0.24)',
          borderWidth: focused ? 2 : 1,
          borderRadius: 999,
          paddingVertical: 9,
          paddingHorizontal: 16,
          gap: 6,
          transform: [{scale: isTV ? 1 : focused ? 1.06 : pressed ? 0.96 : 1}],
        }}>
        <Text
          numberOfLines={1}
          style={{
            color: 'rgba(245, 243, 238, 0.96)',
            fontWeight: '700',
            fontSize: 13,
            letterSpacing: 0.2,
          }}>
          {label}
        </Text>
        <Feather
          name="chevrons-right"
          size={17}
          color="rgba(245, 243, 238, 0.96)"
        />
      </View>
    </Pressable>
  );
};

export default Player;
