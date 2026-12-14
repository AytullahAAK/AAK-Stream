import type {
  SavedSubtitle,
  SubtitleInput,
} from '../../lib/subtitles/savedSubtitles';
import React, {useCallback, useEffect, useState} from 'react';
import {Image, ToastAndroid, View} from 'react-native';
import {OrientationLocker, PORTRAIT} from 'react-native-orientation-locker';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {SmoothCrossfadeGradient} from '../ui/SmoothCrossfadeGradient';
import {useSmoothedPalette} from '../../theme/colorTransition';
import {useAdaptivePerformanceStore} from '../../lib/performance/adaptivePerformance';
import {RemoteHeader} from './RemoteHeader';
import {RemoteMediaCard} from './RemoteMediaCard';
import {RemoteStatusLine} from './RemoteStatusLine';
import {RemoteScrubber} from './RemoteScrubber';
import {RemoteControls} from './RemoteControls';
import {RemoteActionBar} from './RemoteActionBar';
import {
  RemoteSettingsSheets,
  type RemoteSheetType,
  type RemoteSleepOption,
} from './RemoteSettingsSheets';
import {DevicePickerModal} from './DevicePickerModal';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {
  RemoteAudioTrack,
  RemoteQuality,
  RemoteServer,
  RemoteSubtitleTrack,
} from '../../lib/remote/types';
import {EpisodeLink} from '../../lib/providers/types';
import {useDetailPalette} from '../../lib/hooks/useDetailPalette';
import {M3PaletteContext} from '../../theme/M3PaletteContext';
import {isTV} from '../../lib/tv';

interface RemotePlayerScreenProps {
  savedSubtitles?: SavedSubtitle[];
  onAddSavedSubtitle?: (
    track: SubtitleInput,
    origin: SavedSubtitle['origin'],
  ) => Promise<SavedSubtitle | undefined>;
  onRemoveSavedSubtitle?: (id: string) => Promise<void>;
  title?: string;
  subtitle?: string;
  /** Portrait artwork shown in the card. */
  poster?: string;
  /** Wide artwork behind the header; also the accent source, as on Info. */
  backdrop?: string;
  /** Minimizes Cast UI into the floating bubble instead of stopping playback. */
  onBack: () => void;
  /** Explicitly ends casting on the receiver and closes the remote UI. */
  onStopCasting?: () => void;
  /** True when rendered inside the global floating Cast popup window. */
  popupMode?: boolean;
  /** Switches back to local phone playback when available. */
  onSwitchToPhone?: () => void;
  episodes?: EpisodeLink[];
  activeEpisodeIndex?: number;
  onSelectEpisode?: (index: number) => void;
  skipIntervals?: {from: number; to: number; title?: string}[];
  onSkipPress?: (seconds: number) => void;
  /** Shown with a spinner while servers load or the stream resolves. */
  preparingText?: string | null;
  /** Small line under the status, such as torrent download progress. */
  detailText?: string | null;
  onSelectServer?: (server: RemoteServer) => void;
  onSelectAudio?: (track: RemoteAudioTrack) => void;
  onSelectSubtitle?: (track?: RemoteSubtitleTrack) => void;
  onSelectQuality?: (q: RemoteQuality) => void;
}

const BACKDROP_HEIGHT = 360;

export const RemotePlayerScreen: React.FC<RemotePlayerScreenProps> = ({
  savedSubtitles,
  onAddSavedSubtitle,
  onRemoveSavedSubtitle,
  title,
  subtitle,
  poster,
  backdrop,
  onBack,
  onStopCasting,
  popupMode = false,
  onSwitchToPhone,
  episodes,
  activeEpisodeIndex,
  onSelectEpisode,
  skipIntervals,
  onSkipPress,
  preparingText,
  detailText,
  onSelectServer,
  onSelectAudio,
  onSelectSubtitle,
  onSelectQuality,
}) => {
  const rawColors = useDetailPalette(backdrop || poster);
  const paletteStepMs = useAdaptivePerformanceStore(
    state => state.policy.paletteStepMs,
  );
  const colors = useSmoothedPalette(rawColors, 1350, {
    stepMs: Math.max(88, paletteStepMs),
  });
  const status = useRemoteStore(state => state.status);
  const [activeSheet, setActiveSheet] = useState<RemoteSheetType | null>(null);
  const [sleepOption, setSleepOption] = useState<RemoteSleepOption>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(
    null,
  );
  // Open the picker on arrival when nothing is connected yet.
  const [devicePickerVisible, setDevicePickerVisible] = useState(
    () => !useRemoteStore.getState().connectedDevice,
  );
  const closeDevicePicker = useCallback(
    () => setDevicePickerVisible(false),
    [],
  );

  const handleSelectSleep = useCallback((option: RemoteSleepOption) => {
    setSleepOption(option);
    if (typeof option === 'number' && option > 0) {
      setSleepRemainingSec(option * 60);
    } else {
      setSleepRemainingSec(null);
    }
  }, []);

  useEffect(() => {
    if (typeof sleepOption !== 'number' || sleepRemainingSec === null) {
      return;
    }
    if (sleepRemainingSec <= 0) {
      remotePlaybackManager.pause().catch(() => {});
      setSleepOption('off');
      setSleepRemainingSec(null);
      ToastAndroid.show('Sleep timer paused playback', ToastAndroid.SHORT);
      return;
    }
    const timer = setTimeout(() => {
      setSleepRemainingSec(prev => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [sleepOption, sleepRemainingSec]);

  useEffect(() => {
    if (sleepOption === 'end' && status === 'stopped') {
      remotePlaybackManager.pause().catch(() => {});
      setSleepOption('off');
      ToastAndroid.show(
        'Sleep timer paused at end of video',
        ToastAndroid.SHORT,
      );
    }
  }, [sleepOption, status]);

  if (isTV) return null;

  const sleepBadgeText =
    sleepOption === 'end'
      ? 'End'
      : sleepRemainingSec !== null && sleepRemainingSec > 0
        ? `${Math.max(1, Math.ceil(sleepRemainingSec / 60))}m`
        : null;

  const episodeCount = episodes?.length ?? 0;
  const resolvedEpIdx = activeEpisodeIndex ?? -1;
  const hasMultipleEpisodes = episodeCount > 1 && resolvedEpIdx >= 0;
  const hasPreviousEpisode = hasMultipleEpisodes && resolvedEpIdx > 0;
  const hasNextEpisode =
    hasMultipleEpisodes && resolvedEpIdx < episodeCount - 1;

  return (
    <M3PaletteContext.Provider value={colors}>
      <View style={{backgroundColor: colors.background, flex: 1}}>
        <StatusBar style="light" />
        <OrientationLocker orientation={PORTRAIT} />

        {!!(backdrop || poster) && (
          <View
            pointerEvents="none"
            style={{
              height: BACKDROP_HEIGHT,
              left: 0,
              position: 'absolute',
              right: 0,
              top: 0,
            }}>
            <Image
              source={{uri: backdrop || poster}}
              resizeMode="cover"
              resizeMethod="resize"
              blurRadius={backdrop ? 0 : 12}
              style={{height: BACKDROP_HEIGHT, opacity: 0.35, width: '100%'}}
            />
            <SmoothCrossfadeGradient
              colors={[`${colors.background}00`, colors.background]}
              durationMs={1500}
              style={{
                bottom: 0,
                height: BACKDROP_HEIGHT * 0.7,
                left: 0,
                position: 'absolute',
                right: 0,
              }}
            />
          </View>
        )}

        <SafeAreaView
          style={{flex: 1}}
          edges={popupMode ? ['bottom'] : ['top', 'bottom']}>
          <RemoteHeader
            popupMode={popupMode}
            onBack={onBack}
            onStopCasting={onStopCasting}
            onOpenDevicePicker={() => setDevicePickerVisible(true)}
            onOpenSleep={() => setActiveSheet('sleep')}
            sleepBadgeText={sleepBadgeText}
            onSwitchToPhone={onSwitchToPhone}
          />
          <RemoteMediaCard
            title={title}
            subtitle={subtitle}
            poster={poster || backdrop}
          />
          <RemoteStatusLine
            skipIntervals={skipIntervals}
            onSkipPress={onSkipPress}
            preparingText={preparingText}
            detailText={detailText}
          />
          <RemoteScrubber />
          <View style={{paddingBottom: 14, paddingTop: 8}}>
            <RemoteControls
              hasPreviousEpisode={hasPreviousEpisode}
              hasNextEpisode={hasNextEpisode}
              onPreviousEpisode={
                hasMultipleEpisodes
                  ? () => {
                      if (hasPreviousEpisode)
                        onSelectEpisode?.(resolvedEpIdx - 1);
                    }
                  : undefined
              }
              onNextEpisode={
                hasMultipleEpisodes
                  ? () => {
                      if (hasNextEpisode) onSelectEpisode?.(resolvedEpIdx + 1);
                    }
                  : undefined
              }
            />
          </View>
          <View style={{paddingBottom: 8}}>
            <RemoteActionBar
              hasEpisodes={episodeCount > 1}
              sleepBadgeText={sleepBadgeText}
              onOpenSheet={setActiveSheet}
            />
          </View>
        </SafeAreaView>

        <RemoteSettingsSheets
          savedSubtitles={savedSubtitles}
          onAddSavedSubtitle={onAddSavedSubtitle}
          onRemoveSavedSubtitle={onRemoveSavedSubtitle}
          sheetType={activeSheet}
          onClose={() => setActiveSheet(null)}
          episodes={episodes}
          activeEpisodeIndex={activeEpisodeIndex}
          onSelectEpisode={onSelectEpisode}
          onSelectServer={onSelectServer}
          onSelectAudio={onSelectAudio}
          onSelectSubtitle={onSelectSubtitle}
          onSelectQuality={onSelectQuality}
          sleepOption={sleepOption}
          sleepRemainingSec={sleepRemainingSec}
          onSelectSleep={handleSelectSleep}
          subtitleSearchQuery={title}
        />

        <DevicePickerModal
          visible={devicePickerVisible}
          onClose={closeDevicePicker}
          onStopCasting={onStopCasting ?? onBack}
        />
      </View>
    </M3PaletteContext.Provider>
  );
};
