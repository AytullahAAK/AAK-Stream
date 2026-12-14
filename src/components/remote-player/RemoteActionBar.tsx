import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {Pressable, ScrollView, View} from 'react-native';
import AppText from '../ui/Text';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {rippleColor} from '../ui/rippleColor';
import {isTV} from '../../lib/tv';
import type {RemoteSheetType} from './RemoteSettingsSheets';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface RemoteActionBarProps {
  hasEpisodes: boolean;
  sleepBadgeText?: string | null;
  onOpenSheet: (sheet: RemoteSheetType) => void;
}

const Action = ({
  icon,
  label,
  active = false,
  badge,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  badge?: string | null;
  onPress: () => void;
}) => {
  const colors = useM3Colors();
  const fg = active ? colors.primary : colors.onSurfaceVariant;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label} (${badge})` : label}
      onPress={onPress}
      android_ripple={{
        color: rippleColor(colors.onSurfaceVariant),
        borderless: true,
        radius: 36,
      }}
      style={{
        alignItems: 'center',
        backgroundColor: active ? colors.secondaryContainer : 'transparent',
        borderRadius: 16,
        gap: 3,
        minWidth: 56,
        paddingHorizontal: 6,
        paddingVertical: 8,
      }}>
      <View>
        <MaterialCommunityIcons
          name={icon}
          size={22}
          color={active ? colors.onSecondaryContainer : fg}
        />
        {active ? (
          <View
            style={{
              backgroundColor: colors.primary,
              borderRadius: 3,
              height: 5,
              position: 'absolute',
              right: -3,
              top: -1,
              width: 5,
            }}
          />
        ) : null}
      </View>
      <AppText
        role="labelSmall"
        numberOfLines={1}
        style={{color: active ? colors.onSecondaryContainer : fg}}>
        {badge || label}
      </AppText>
    </Pressable>
  );
};

/** Organized horizontal dock exposing every essential Cast player control cleanly. */
export const RemoteActionBar: React.FC<RemoteActionBarProps> = ({
  hasEpisodes,
  sleepBadgeText,
  onOpenSheet,
}) => {
  const servers = useRemoteStore(state => state.servers);
  const qualities = useRemoteStore(state => state.qualities);
  const activeSubtitleTrackId = useRemoteStore(
    state => state.activeSubtitleTrackId,
  );
  const subtitleDelayMs = useRemoteStore(state => state.subtitleDelayMs);
  const audioDelayMs = useRemoteStore(state => state.audioDelayMs);
  const playbackRate = useRemoteStore(state => state.playbackRate);
  const isMuted = useRemoteStore(state => state.isMuted);
  const volumeBoost = useRemoteStore(state => state.volumeBoost);
  const connectedDevice = useRemoteStore(state => state.connectedDevice);

  if (isTV) return null;

  const hasSourceOrQuality = servers.length > 1 || qualities.length > 1;
  const speedBadge = playbackRate !== 1 ? `${playbackRate}x` : null;
  const volumeBadge = !isMuted && volumeBoost > 1.01 ? `${Math.round(volumeBoost * 100)}%` : null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        alignItems: 'center',
        flexGrow: 1,
        gap: 4,
        justifyContent: 'center',
        paddingHorizontal: 12,
      }}>
      {hasEpisodes && (
        <Action
          icon="playlist-play"
          label="Episodes"
          onPress={() => onOpenSheet('episodes')}
        />
      )}
      {hasSourceOrQuality && (
        <Action
          icon={servers.length > 1 ? 'server' : 'high-definition-box'}
          label={servers.length > 1 ? 'Source' : 'Quality'}
          onPress={() => onOpenSheet(servers.length > 1 ? 'server' : 'quality')}
        />
      )}
      <Action
        icon="music-note-outline"
        label="Audio"
        active={audioDelayMs !== 0}
        onPress={() => onOpenSheet('audio')}
      />
      <Action
        icon="subtitles-outline"
        label="Subtitles"
        active={Boolean(activeSubtitleTrackId) || subtitleDelayMs !== 0}
        onPress={() => onOpenSheet('subtitles')}
      />
      <Action
        icon={isMuted ? 'volume-off' : 'volume-high'}
        label="Volume"
        active={isMuted || volumeBoost > 1.01}
        badge={volumeBadge}
        onPress={() => onOpenSheet('volume')}
      />
      {(!connectedDevice || connectedDevice.type === 'cast') && (
        <Action
          icon="speedometer"
          label="Speed"
          active={Boolean(speedBadge)}
          badge={speedBadge}
          onPress={() => onOpenSheet('speed')}
        />
      )}
      <Action
        icon="timer-outline"
        label="Sleep"
        active={Boolean(sleepBadgeText)}
        badge={sleepBadgeText}
        onPress={() => onOpenSheet('sleep')}
      />
    </ScrollView>
  );
};
