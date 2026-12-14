import type {SavedSubtitle, SubtitleInput} from '../../lib/subtitles/savedSubtitles';
import RemovableSubtitleRow from '../RemovableSubtitleRow';
import {languageLabel} from '../../lib/player/languageLabel';
import {isRemotePlaybackCanceled} from '../../lib/remote/remotePlaybackErrors';
import * as DocumentPicker from 'expo-document-picker';
import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Pressable, View} from 'react-native';
import {Host, Slider} from '@expo/ui/jetpack-compose';
import {fillMaxWidth} from '@expo/ui/jetpack-compose/modifiers';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {MAX_PLAYER_DELAY_MS, formatDelay} from '../PlayerDelayControl';
import AppText from '../ui/Text';
import {useM3Colors, useM3HostTheme} from '../../theme/M3PaletteContext';
import {rippleColor} from '../ui/rippleColor';
import SearchSubtitles, {FoundSubtitle} from '../SearchSubtitles';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {RemoteVolumeRow} from './RemoteVolumeRow';
import {
  RemoteAudioTrack,
  RemoteQuality,
  RemoteServer,
  RemoteSubtitleTrack,
} from '../../lib/remote/types';
import {EpisodeLink} from '../../lib/providers/types';
import {isTV} from '../../lib/tv';
import {
  RemoteSheet,
  RemoteSheetEmpty,
  RemoteSheetOption,
  RemoteSheetSectionLabel,
} from './RemoteSheet';

const qualityDetail = (q: RemoteQuality): string =>
  [
    q.bitrate
      ? q.bitrate >= 1e6
        ? `${(q.bitrate / 1e6).toFixed(1)} Mbps`
        : `${Math.round(q.bitrate / 1e3)} kbps`
      : undefined,
    q.width && q.height ? `${q.width}×${q.height}` : q.resolution,
  ]
    .filter(Boolean)
    .join(' · ');

const qualityIcon = (
  q: RemoteQuality,
): 'video-4k-box' | 'high-definition' | 'standard-definition' =>
  (q.height ?? 0) >= 2160
    ? 'video-4k-box'
    : (q.height ?? 0) >= 720
      ? 'high-definition'
      : 'standard-definition';

export type RemoteSheetType =
  | 'server'
  | 'audio'
  | 'subtitles'
  | 'quality'
  | 'speed'
  | 'volume'
  | 'sleep'
  | 'episodes';

export type RemoteSleepOption = 'off' | 'end' | number;

interface RemoteSettingsSheetsProps {
  savedSubtitles?: SavedSubtitle[];
  onAddSavedSubtitle?: (track: SubtitleInput, origin: SavedSubtitle['origin']) => Promise<SavedSubtitle | undefined>;
  onRemoveSavedSubtitle?: (id: string) => Promise<void>;
  sheetType: RemoteSheetType | null;
  onClose: () => void;
  episodes?: EpisodeLink[];
  activeEpisodeIndex?: number;
  onSelectEpisode?: (index: number) => void;
  onSelectServer?: (server: RemoteServer) => void;
  onSelectAudio?: (track: RemoteAudioTrack) => void;
  onSelectSubtitle?: (track?: RemoteSubtitleTrack) => void;
  onSelectQuality?: (q: RemoteQuality) => void;
  sleepOption?: RemoteSleepOption;
  sleepRemainingSec?: number | null;
  onSelectSleep?: (option: RemoteSleepOption) => void;
  /** Starting text for the online subtitle search. */
  subtitleSearchQuery?: string;
}

const SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
const VOLUME_BOOST_PRESETS = [1.0, 1.25, 1.5, 1.75, 2.0];
const BOOST_AMBER = '#FFB74D';

const RemoteVolumeBoostControl: React.FC = () => {
  const colors = useM3Colors();
  const hostTheme = useM3HostTheme();
  const applied = useRemoteStore(state => state.volumeBoost);
  const [draft, setDraft] = useState(applied);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string>();
  const dragRef = useRef<number | null>(null);

  useEffect(() => {
    setDraft(applied);
  }, [applied]);

  const apply = (nextBoost: number) => {
    const snapped = Math.round(Math.max(1, Math.min(2, nextBoost)) * 20) / 20;
    setDraft(snapped);
    dragRef.current = null;
    if (Math.abs(snapped - useRemoteStore.getState().volumeBoost) < 0.01) return;
    setApplying(true);
    setError(undefined);
    remotePlaybackManager
      .applyVolumeBoost(snapped)
      .catch((err: Error) => {
        if (!isRemotePlaybackCanceled(err)) {
          setError(err.message || 'Unable to apply volume boost');
        }
      })
      .finally(() => setApplying(false));
  };

  const boosted = draft > 1.01;
  const percent = Math.round(draft * 100);

  return (
    <View style={{paddingHorizontal: 16, paddingTop: 14, gap: 10}}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
          <MaterialCommunityIcons
            name="volume-vibrate"
            size={20}
            color={boosted ? BOOST_AMBER : colors.onSurfaceVariant}
          />
          <View style={{flex: 1}}>
            <AppText role="titleSmall" style={{color: colors.onSurface}}>
              Volume boost
            </AppText>
            <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
              Amplifies quiet dialogue up to 200%
            </AppText>
          </View>
        </View>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
          {applying ? <ActivityIndicator size="small" color={BOOST_AMBER} /> : null}
          <View
            style={{
              backgroundColor: boosted ? 'rgba(255, 183, 77, 0.18)' : colors.surfaceContainerHighest,
              borderColor: boosted ? 'rgba(255, 183, 77, 0.45)' : 'transparent',
              borderRadius: 999,
              borderWidth: boosted ? 1 : 0,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}>
            <AppText
              role="labelMedium"
              style={{
                color: boosted ? BOOST_AMBER : colors.onSurfaceVariant,
                fontVariant: ['tabular-nums'],
              }}>
              {boosted ? `${percent}% (+${percent - 100}%)` : 'Off · 100%'}
            </AppText>
          </View>
        </View>
      </View>

      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease volume boost"
          disabled={applying || draft <= 1.01}
          onPress={() => apply(draft - 0.1)}
          style={{
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerHighest,
            borderRadius: 18,
            height: 36,
            justifyContent: 'center',
            opacity: applying || draft <= 1.01 ? 0.38 : 1,
            width: 36,
          }}>
          <MaterialCommunityIcons name="minus" size={18} color={colors.onSurface} />
        </Pressable>
        <View style={{flex: 1, minHeight: 40, justifyContent: 'center'}}>
          <Host matchContents={{vertical: true}} style={{width: '100%'}} {...hostTheme}>
            <Slider
              value={draft}
              min={1}
              max={2}
              colors={{
                thumbColor: boosted ? BOOST_AMBER : colors.primary,
                activeTrackColor: boosted ? BOOST_AMBER : colors.primary,
                inactiveTrackColor: colors.surfaceContainerHighest,
              }}
              onValueChange={next => {
                dragRef.current = next;
                setDraft(Math.round(Math.max(1, Math.min(2, next)) * 20) / 20);
              }}
              onValueChangeFinished={() => {
                if (dragRef.current !== null) apply(dragRef.current);
              }}
              modifiers={[fillMaxWidth()]}
            />
          </Host>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase volume boost"
          disabled={applying || draft >= 1.99}
          onPress={() => apply(draft + 0.1)}
          style={{
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerHighest,
            borderRadius: 18,
            height: 36,
            justifyContent: 'center',
            opacity: applying || draft >= 1.99 ? 0.38 : 1,
            width: 36,
          }}>
          <MaterialCommunityIcons name="plus" size={18} color={colors.onSurface} />
        </Pressable>
      </View>

      <View style={{flexDirection: 'row', gap: 8}}>
        {VOLUME_BOOST_PRESETS.map(level => {
          const active = Math.abs(applied - level) < 0.03;
          const isBoostedPreset = level > 1.01;
          return (
            <Pressable
              key={level}
              accessibilityRole="button"
              accessibilityLabel={`Set volume boost to ${Math.round(level * 100)} percent`}
              disabled={applying}
              onPress={() => apply(level)}
              style={{
                alignItems: 'center',
                backgroundColor: active
                  ? isBoostedPreset
                    ? 'rgba(255, 183, 77, 0.22)'
                    : colors.primaryContainer
                  : colors.surfaceContainerHigh,
                borderColor: active
                  ? isBoostedPreset
                    ? BOOST_AMBER
                    : colors.primary
                  : 'transparent',
                borderRadius: 14,
                borderWidth: active ? 1 : 0,
                flex: 1,
                opacity: applying ? 0.65 : 1,
                paddingVertical: 10,
              }}>
              <AppText
                role="labelMedium"
                style={{
                  color: active
                    ? isBoostedPreset
                      ? BOOST_AMBER
                      : colors.onPrimaryContainer
                    : colors.onSurface,
                  fontVariant: ['tabular-nums'],
                }}>
                {Math.round(level * 100)}%
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <AppText role="bodySmall" style={{color: colors.error}}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
};
const SLEEP_PRESETS: Array<{value: RemoteSleepOption; label: string; detail?: string}> = [
  {value: 'off', label: 'Off', detail: 'Play continuously'},
  {value: 15, label: '15 minutes'},
  {value: 30, label: '30 minutes'},
  {value: 45, label: '45 minutes'},
  {value: 60, label: '1 hour'},
  {value: 90, label: '1 hour 30 minutes'},
  {value: 'end', label: 'End of episode', detail: 'Pause when current video finishes'},
];

const TITLES: Record<RemoteSheetType, string> = {
  server: 'Server & Source',
  audio: 'Audio',
  subtitles: 'Subtitles',
  quality: 'Quality',
  speed: 'Playback speed',
  volume: 'Receiver volume',
  sleep: 'Sleep timer',
  episodes: 'Episodes',
};

const DELAY_STEP_MS = 50;
const DELAY_LONG_STEP_MS = 500;

const DelayStepButton: React.FC<{
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  disabled?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}> = ({icon, label, disabled, onPress, onLongPress}) => {
  const colors = useM3Colors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{color: rippleColor(colors.onSurface), borderless: true}}
      style={{
        alignItems: 'center',
        backgroundColor: colors.surfaceContainerHighest,
        borderRadius: 20,
        height: 40,
        justifyContent: 'center',
        opacity: disabled ? 0.38 : 1,
        width: 40,
      }}>
      <MaterialCommunityIcons
        name={icon}
        size={20}
        color={colors.onSurface}
      />
    </Pressable>
  );
};

/**
 * Delay row laid out like the sheet's list rows. The value is a draft until
 * Apply, because applying reloads the stream at the current position.
 * Tap moves 0.05s, long press 0.5s.
 */
const RemoteDelayRow: React.FC<{
  kind: 'audio' | 'subtitle';
  disabledText?: string;
}> = ({kind, disabledText}) => {
  const colors = useM3Colors();
  const applied = useRemoteStore(state =>
    kind === 'audio' ? state.audioDelayMs : state.subtitleDelayMs,
  );
  const [draft, setDraft] = useState(applied);
  const [applying, setApplying] = useState(false);
  useEffect(() => setDraft(applied), [applied]);
  const disabled = Boolean(disabledText) || applying;
  const changed = draft !== applied;

  const step = (amount: number) =>
    setDraft(current =>
      Math.max(
        -MAX_PLAYER_DELAY_MS,
        Math.min(MAX_PLAYER_DELAY_MS, current + amount),
      ),
    );

  const apply = () => {
    const {audioDelayMs, subtitleDelayMs} = useRemoteStore.getState();
    setApplying(true);
    remotePlaybackManager
      .applyDelays(
        kind === 'subtitle' ? draft : subtitleDelayMs,
        kind === 'audio' ? draft : audioDelayMs,
      )
      .catch((error: Error) => {
        if (!isRemotePlaybackCanceled(error))
          useRemoteStore
            .getState()
            .setErrorMessage(error?.message || 'Unable to apply the delay');
      })
      .finally(() => setApplying(false));
  };

  const later = kind === 'audio' ? 'Sound plays later' : 'Text shows later';
  const earlier =
    kind === 'audio' ? 'Sound plays earlier' : 'Text shows earlier';
  const supportingText =
    disabledText ||
    (applying
      ? 'Reloading the stream\u2026'
      : draft === 0
        ? 'In sync'
        : draft > 0
          ? later
          : earlier);

  return (
    <>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: 16,
          minHeight: 56,
          paddingHorizontal: 16,
          paddingVertical: 10,
        }}>
        <MaterialCommunityIcons
          name={kind === 'audio' ? 'timer-sync-outline' : 'closed-caption-outline'}
          size={22}
          color={colors.onSurfaceVariant}
        />
        <View style={{flex: 1, minWidth: 0}}>
          <AppText
            role="bodyLarge"
            numberOfLines={1}
            style={{color: colors.onSurface}}>
            {kind === 'audio' ? 'Audio delay' : 'Subtitle delay'}
          </AppText>
          <AppText
            role="bodyMedium"
            numberOfLines={1}
            style={{color: colors.onSurfaceVariant}}>
            {supportingText}
          </AppText>
        </View>
        <View style={{alignItems: 'center', flexDirection: 'row'}}>
          <DelayStepButton
            icon="minus"
            label="0.05 seconds earlier"
            disabled={disabled || draft <= -MAX_PLAYER_DELAY_MS}
            onPress={() => step(-DELAY_STEP_MS)}
            onLongPress={() => step(-DELAY_LONG_STEP_MS)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${formatDelay(draft)}. Reset to zero`}
            disabled={disabled}
            onPress={() => setDraft(0)}
            style={{minWidth: 68, paddingVertical: 8}}>
            <AppText
              role="titleMedium"
              style={{
                color: draft === 0 ? colors.onSurface : colors.primary,
                fontVariant: ['tabular-nums'],
                textAlign: 'center',
              }}>
              {formatDelay(draft)}
            </AppText>
          </Pressable>
          <DelayStepButton
            icon="plus"
            label="0.05 seconds later"
            disabled={disabled || draft >= MAX_PLAYER_DELAY_MS}
            onPress={() => step(DELAY_STEP_MS)}
            onLongPress={() => step(DELAY_LONG_STEP_MS)}
          />
        </View>
      </View>
      {changed && !disabledText ? (
        <View
          style={{
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'flex-end',
            paddingBottom: 8,
            paddingHorizontal: 16,
          }}>
          <Pressable
            accessibilityRole="button"
            disabled={applying}
            onPress={() => setDraft(applied)}
            style={{borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10}}>
            <AppText role="labelLarge" style={{color: colors.primary}}>
              Cancel
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={applying}
            onPress={apply}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 20,
              opacity: applying ? 0.6 : 1,
              paddingHorizontal: 24,
              paddingVertical: 10,
            }}>
            <AppText role="labelLarge" style={{color: colors.onPrimary}}>
              {applying ? 'Applying\u2026' : 'Apply'}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </>
  );
};

export const RemoteSettingsSheets: React.FC<RemoteSettingsSheetsProps> = ({
  savedSubtitles = [],
  onAddSavedSubtitle,
  onRemoveSavedSubtitle,
  sheetType,
  onClose,
  episodes,
  activeEpisodeIndex,
  onSelectEpisode,
  onSelectServer,
  onSelectAudio,
  onSelectSubtitle,
  onSelectQuality,
  sleepOption = 'off',
  sleepRemainingSec,
  onSelectSleep,
  subtitleSearchQuery,
}) => {
  const [searchQuery, setSearchQuery] = useState(subtitleSearchQuery || '');
  const colors = useM3Colors();
  const servers = useRemoteStore(state => state.servers);
  const activeServerId = useRemoteStore(state => state.activeServerId);
  const audioTracks = useRemoteStore(state => state.audioTracks);
  const activeAudioTrackId = useRemoteStore(state => state.activeAudioTrackId);
  const subtitleTracks = useRemoteStore(state => state.subtitleTracks);
  const activeSubtitleTrackId = useRemoteStore(
    state => state.activeSubtitleTrackId,
  );
  const qualities = useRemoteStore(state => state.qualities);
  const activeQualityId = useRemoteStore(state => state.activeQualityId);
  const playbackRate = useRemoteStore(state => state.playbackRate);
  const connectedDevice = useRemoteStore(state => state.connectedDevice);
  const volume = useRemoteStore(state => state.volume);
  const isMuted = useRemoteStore(state => state.isMuted);
  const lastVolumeRef = React.useRef(volume > 0.05 ? volume : 0.5);
  useEffect(() => {
    if (volume > 0.05 && !isMuted) {
      lastVolumeRef.current = volume;
    }
  }, [volume, isMuted]);

  if (isTV) return null;

  const select = (action: () => void) => {
    action();
    onClose();
  };

  const handleSelectSpeed = (speed: number) => {
    const client = remotePlaybackManager.getCastClient();
    if (!client || connectedDevice?.type !== 'cast') {
      useRemoteStore
        .getState()
        .setErrorMessage('Playback speed is unavailable on this receiver');
      return;
    }
    client
      .setPlaybackRate(speed)
      .then(() => useRemoteStore.getState().setPlaybackRate(speed))
      .catch((error: Error) => {
        if (!isRemotePlaybackCanceled(error))
          useRemoteStore.getState().setErrorMessage(error.message || 'Unable to change playback speed');
      });
  };

  const addSubtitle = async (track: SubtitleInput, origin: SavedSubtitle['origin'] = 'search') => {
    try {
      const saved = onAddSavedSubtitle ? await onAddSavedSubtitle(track, origin) : undefined;
      if (onAddSavedSubtitle && !saved) return; // Episode changed while downloading.
      onClose();
      await remotePlaybackManager.addExternalSubtitle(saved ? {...saved, savedSubtitleId: saved.id} : track);
    } catch (error) {
      if (!isRemotePlaybackCanceled(error)) useRemoteStore.getState().setErrorMessage(error instanceof Error ? error.message : 'Could not add subtitle');
    }
  };
  const removeSubtitle = async (saved: SavedSubtitle) => {
    try {
      const active = useRemoteStore.getState().subtitleTracks.find(sub => sub.id === useRemoteStore.getState().activeSubtitleTrackId);
      if (active?.uri === saved.uri || active?.savedSubtitleId === saved.id) await remotePlaybackManager.setActiveSubtitleTrack(undefined);
      await onRemoveSavedSubtitle?.(saved.id);
      // Keep receiver ordinals stable for the active session. Removed cache rows
      // are hidden below; the next media load rebuilds the receiver's track list.
    } catch (error) {useRemoteStore.getState().setErrorMessage(error instanceof Error ? error.message : 'Could not remove subtitle');}
  };

  const pickSubtitleFile = async () => {
    try {
      // The picker copies the file into the app cache, the only local
      // folder the phone server shares with the receiver.
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'text/vtt',
          'application/x-subrip',
          'text/srt',
          'application/ttml+xml',
          'text/plain',
          'application/octet-stream',
        ],
        multiple: false,
        copyToCacheDirectory: true,
      });
      const asset = !res.canceled ? res.assets?.[0] : undefined;
      if (!asset) return;
      await addSubtitle({
        uri: asset.uri,
        title: asset.name || 'External subtitle',
        language: 'und',
        type: asset.mimeType && !['text/plain', 'application/octet-stream'].includes(asset.mimeType) ? asset.mimeType : undefined,
      }, 'file');
    } catch (error: any) {
      useRemoteStore
        .getState()
        .setErrorMessage(error?.message || 'Could not open the subtitle file');
    }
  };

  const renderContent = () => {
    switch (sheetType) {
      case 'server': {
        const qualityRows = qualities.map((q, i) => (
          <RemoteSheetOption
            key={`q-${q.id || i}`}
            icon={qualityIcon(q)}
            title={q.height ? `${q.height}p` : q.label}
            supportingText={qualityDetail(q)}
            selected={q.id === activeQualityId}
            onPress={() => select(() => onSelectQuality?.(q))}
          />
        ));
        return (
          <>
            <RemoteSheetSectionLabel text="Server" />
            {servers.length === 0 ? (
              <RemoteSheetEmpty text="No other servers for this title" />
            ) : (
              servers.map((server, i) => (
                <RemoteSheetOption
                  key={server.id || i}
                  icon="dns"
                  title={server.name}
                  supportingText={[
                    server.quality,
                    ...(server.tags || []).filter(
                      t => t && t !== server.quality,
                    ),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  selected={server.id === activeServerId}
                  onPress={() =>
                    select(() => {
                      useRemoteStore.getState().setActiveServerId(server.id);
                      onSelectServer?.(server);
                    })
                  }
                />
              ))
            )}
            {qualities.length > 1 && (
              <>
                <RemoteSheetSectionLabel text="Quality" />
                {qualityRows}
              </>
            )}
          </>
        );
      }

      case 'quality':
        return qualities.length === 0 ? (
          <RemoteSheetEmpty text="This stream has a single quality" />
        ) : (
          qualities.map((q, i) => (
            <RemoteSheetOption
              key={q.id || i}
              icon={qualityIcon(q)}
              title={q.height ? `${q.height}p` : q.label}
              supportingText={qualityDetail(q)}
              selected={q.id === activeQualityId}
              onPress={() => select(() => onSelectQuality?.(q))}
            />
          ))
        );

      case 'audio':
        return (
          <>
            {audioTracks.length === 0 ? (
              <RemoteSheetEmpty text="Reading audio tracks…" />
            ) : (
              audioTracks.map((track, i) => {
                const language = languageLabel(track.language);
                return (
                  <RemoteSheetOption
                    key={track.id || i}
                    title={languageLabel(track.title, language || `Track ${i + 1}`)}
                    supportingText={[language, track.codec]
                      .filter(Boolean)
                      .join(' · ')}
                    selected={
                      activeAudioTrackId
                        ? track.id === activeAudioTrackId
                        : Boolean(track.isSelected)
                    }
                    onPress={() =>
                      select(() =>
                        onSelectAudio
                          ? onSelectAudio(track)
                          : remotePlaybackManager
                              .switchAudioTrack(track)
                              .catch(() => {}),
                      )
                    }
                  />
                );
              })
            )}
            <RemoteSheetSectionLabel text="Sync" />
            <RemoteDelayRow kind="audio" />
          </>
        );

      case 'subtitles':
        return (
          <>
            <RemoteSheetOption
              title="Off"
              selected={!activeSubtitleTrackId}
              onPress={() => select(() => onSelectSubtitle?.(undefined))}
            />
            {subtitleTracks.filter(sub => !sub.savedSubtitleId || savedSubtitles.some(saved => saved.id === sub.savedSubtitleId)).map((sub, i) => {
              const language = languageLabel(sub.language);
              const saved = savedSubtitles.find(item => item.uri === sub.uri || item.id === sub.savedSubtitleId);
              return (
                <RemovableSubtitleRow key={sub.id || i} title={saved?.title || ''}
                  color={colors.onSurface} onRemove={saved && onRemoveSavedSubtitle ? () => {void removeSubtitle(saved);} : undefined}>
                <RemoteSheetOption
                  key={sub.id || i}
                  title={languageLabel(sub.title, language || `Subtitle ${i + 1}`)}
                  supportingText={[
                    language,
                    saved ? (saved.origin === 'search' ? 'Saved search' : 'Saved file') : sub.isEmbedded ? 'Embedded' : 'External',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  selected={sub.id === activeSubtitleTrackId}
                  onPress={() => select(() => onSelectSubtitle?.(sub))}
                />
                </RemovableSubtitleRow>
              );
            })}
            {savedSubtitles.filter(saved => !subtitleTracks.some(sub => sub.uri === saved.uri)).map(saved => (
              <RemovableSubtitleRow key={saved.id} title={saved.title} color={colors.onSurface}
                onRemove={onRemoveSavedSubtitle ? () => {void removeSubtitle(saved);} : undefined}>
                <RemoteSheetOption title={saved.title} supportingText={`${languageLabel(saved.language)} · Saved`}
                  onPress={() => {onClose(); void remotePlaybackManager.addExternalSubtitle({...saved, savedSubtitleId: saved.id}).catch(() => {});}} />
              </RemovableSubtitleRow>
            ))}
            <RemoteSheetSectionLabel text="Sync" />
            <RemoteDelayRow
              kind="subtitle"
              disabledText={
                activeSubtitleTrackId ? undefined : 'Turn on a subtitle first'
              }
            />
            <RemoteSheetSectionLabel text="Add subtitles" />
            <RemoteSheetOption
              icon="file-document-outline"
              title="Add external file"
              supportingText="SRT, VTT or TTML from this phone"
              onPress={pickSubtitleFile}
            />
            <SearchSubtitles
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onAddSubtitle={addSubtitle}
              renderTrigger={open => (
                <RemoteSheetOption
                  icon="earth"
                  title="Search subtitles online"
                  supportingText="Find subtitles for this video"
                  onPress={open}
                />
              )}
            />
          </>
        );

      case 'speed':
        return SPEEDS.map(speed => (
          <RemoteSheetOption
            key={speed}
            icon="speedometer"
            title={speed === 1 ? 'Normal (1.0x)' : `${speed}x`}
            selected={playbackRate === speed}
            onPress={() => select(() => handleSelectSpeed(speed))}
          />
        ));

      case 'volume':
        return (
          <View style={{paddingBottom: 12}}>
            {!connectedDevice ? (
              <RemoteSheetEmpty text="Connect to a Google Cast or DLNA device to adjust receiver volume" />
            ) : (
              <>
                <RemoteVolumeRow
                  header={<RemoteSheetSectionLabel text={connectedDevice.name} />}
                />
                <RemoteSheetOption
                  icon={isMuted || volume <= 0 ? 'volume-high' : 'volume-off'}
                  title={isMuted || volume <= 0 ? 'Restore audio (50%+)' : 'Silence TV audio'}
                  supportingText={isMuted || volume <= 0 ? 'Restore previous volume level' : 'Set receiver volume to 0% without pausing'}
                  selected={isMuted || volume <= 0}
                  onPress={() => {
                    const target = isMuted || volume <= 0 ? lastVolumeRef.current : 0;
                    remotePlaybackManager.setVolume(target).catch(() => {});
                  }}
                />
                <RemoteSheetSectionLabel text="Quick presets" />
                <View style={{flexDirection: 'row', gap: 8, paddingHorizontal: 16}}>
                  {[0.25, 0.5, 0.75, 1.0].map(level => (
                    <Pressable
                      key={level}
                      accessibilityRole="button"
                      accessibilityLabel={`Set volume to ${Math.round(level * 100)} percent`}
                      onPress={() => {
                        remotePlaybackManager.setVolume(level).catch(() => {});
                      }}
                      style={{
                        alignItems: 'center',
                        backgroundColor: colors.surfaceContainerHigh,
                        borderRadius: 14,
                        flex: 1,
                        paddingVertical: 11,
                      }}>
                      <AppText role="labelLarge" style={{color: colors.onSurface}}>
                        {Math.round(level * 100)}%
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                <RemoteVolumeBoostControl />
              </>
            )}
          </View>
        );

      case 'sleep':
        return (
          <>
            {sleepRemainingSec !== null && sleepRemainingSec !== undefined && sleepRemainingSec > 0 ? (
              <AppText
                role="bodyMedium"
                style={{color: colors.primary, paddingHorizontal: 16, paddingBottom: 6}}>
                {`Pausing in ${Math.floor(sleepRemainingSec / 60)}m ${(sleepRemainingSec % 60).toString().padStart(2, '0')}s`}
              </AppText>
            ) : null}
            {SLEEP_PRESETS.map(preset => (
              <RemoteSheetOption
                key={String(preset.value)}
                icon={preset.value === 'off' ? 'timer-off-outline' : 'timer-outline'}
                title={preset.label}
                supportingText={preset.detail}
                selected={sleepOption === preset.value}
                onPress={() => select(() => onSelectSleep?.(preset.value))}
              />
            ))}
          </>
        );

      case 'episodes':
        return !episodes || episodes.length === 0 ? (
          <RemoteSheetEmpty text="No episodes available" />
        ) : (
          episodes.map((ep, i) => (
            <RemoteSheetOption
              key={ep.id || ep.link || i}
              thumbnail={ep.image}
              icon="play-circle"
              thumbnailPlaceholder
              title={ep.title || `Episode ${i + 1}`}
              supportingText={ep.description}
              selected={i === activeEpisodeIndex}
              onPress={() => select(() => onSelectEpisode?.(i))}
            />
          ))
        );

      default:
        return null;
    }
  };

  return (
    <RemoteSheet
      visible={Boolean(sheetType)}
      title={sheetType ? TITLES[sheetType] : ''}
      enableContentPanningGesture={sheetType !== 'volume'}
      onClose={onClose}>
      {renderContent()}
    </RemoteSheet>
  );
};
