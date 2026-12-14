import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useState} from 'react';
import {Host, Switch} from '@expo/ui/jetpack-compose';
import {Clipboard, Pressable, ToastAndroid, View} from 'react-native';
import IconButton from '../ui/IconButton';
import AppText from '../ui/Text';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {useM3Colors, useM3HostTheme} from '../../theme/M3PaletteContext';
import {rippleColor} from '../ui/rippleColor';
import {isTV} from '../../lib/tv';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {settingsStorage} from '../../lib/storage';
import {RemoteSheet, RemoteSheetSectionLabel} from './RemoteSheet';
import {RemoteVolumeRow} from './RemoteVolumeRow';

interface RemoteHeaderProps {
  onBack: () => void;
  onStopCasting?: () => void;
  popupMode?: boolean;
  onOpenDevicePicker: () => void;
  onOpenSleep?: () => void;
  sleepBadgeText?: string | null;
  onSwitchToPhone?: () => void;
}

export const RemoteHeader: React.FC<RemoteHeaderProps> = ({
  onBack,
  onStopCasting,
  popupMode = false,
  onOpenDevicePicker,
  onOpenSleep,
  sleepBadgeText,
  onSwitchToPhone,
}) => {
  const colors = useM3Colors();
  const connectedDevice = useRemoteStore(state => state.connectedDevice);
  const volume = useRemoteStore(state => state.volume);
  const isMuted = useRemoteStore(state => state.isMuted);
  const volumeBoost = useRemoteStore(state => state.volumeBoost);
  const lastVolumeRef = React.useRef(volume > 0.05 ? volume : 0.5);
  React.useEffect(() => {
    if (volume > 0.05 && !isMuted) {
      lastVolumeRef.current = volume;
    }
  }, [volume, isMuted]);
  const [menuVisible, setMenuVisible] = useState(false);
  const [castHls, setCastHls] = useState(() =>
    remotePlaybackManager.isCastHlsEnabled(),
  );
  const [autoPlayNext, setAutoPlayNext] = useState(() =>
    settingsStorage.isAutoPlayNextEpisodeEnabled(),
  );

  const [volumeKeys, setVolumeKeys] = useState(() =>
    remotePlaybackManager.isVolumeKeysEnabled(),
  );

  if (isTV) return null;

  const copy = (value: string | undefined, label: string) => {
    if (!value) {
      ToastAndroid.show(`No ${label} to copy`, ToastAndroid.SHORT);
      return;
    }
    Clipboard.setString(value);
    ToastAndroid.show(`${label[0].toUpperCase()}${label.slice(1)} copied`, ToastAndroid.SHORT);
    setMenuVisible(false);
  };

  const toggleVolumeKeys = (enabled: boolean) => {
    remotePlaybackManager.setVolumeKeysEnabled(enabled);
    setVolumeKeys(enabled);
  };

  const toggleCastHls = (enabled: boolean) => {
    remotePlaybackManager.setCastHlsEnabled(enabled);
    setCastHls(enabled);
  };

  const toggleAutoPlayNext = (enabled: boolean) => {
    settingsStorage.setAutoPlayNextEpisode(enabled);
    setAutoPlayNext(enabled);
  };

  const effectivelyMuted = isMuted || volume <= 0;

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: 4,
        paddingLeft: 4,
        paddingRight: 16,
        paddingTop: 4,
      }}>
      <IconButton
        icon={popupMode ? 'chevron-down' : 'arrow-left'}
        label="Minimize cast player to bubble"
        contentColor={colors.onSurface}
        onPress={onBack}
      />
      {!popupMode ? (
        <IconButton
          icon="picture-in-picture-bottom-right-outline"
          label="Minimize to floating chat head"
          contentColor={colors.onSurfaceVariant}
          onPress={onBack}
        />
      ) : null}
      <View style={{flex: 1}} />
      {sleepBadgeText && onOpenSleep ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sleep timer active: ${sleepBadgeText}`}
          onPress={onOpenSleep}
          style={{
            alignItems: 'center',
            backgroundColor: colors.secondaryContainer,
            borderRadius: 999,
            flexDirection: 'row',
            gap: 4,
            height: 36,
            paddingHorizontal: 10,
          }}>
          <MaterialCommunityIcons
            name="timer-outline"
            size={15}
            color={colors.onSecondaryContainer}
          />
          <AppText role="labelSmall" style={{color: colors.onSecondaryContainer}}>
            {sleepBadgeText}
          </AppText>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityLabel="Playback device"
        accessibilityRole="button"
        onPress={onOpenDevicePicker}
        android_ripple={{color: rippleColor(colors.onSurfaceVariant), borderless: false}}
        style={{
          alignItems: 'center',
          backgroundColor: colors.surfaceContainerHigh,
          borderColor: 'rgba(245, 243, 238, 0.1)',
          borderRadius: 20,
          borderWidth: 1,
          flexDirection: 'row',
          gap: 8,
          height: 40,
          maxWidth: '62%',
          overflow: 'hidden',
          paddingLeft: 12,
          paddingRight: 8,
        }}>
        <MaterialCommunityIcons
          name={
            !connectedDevice
              ? 'cast'
              : connectedDevice.type === 'cast'
                ? 'cast-connected'
                : 'television'
          }
          size={18}
          color={colors.primary}
        />
        <AppText
          role="labelLarge"
          numberOfLines={1}
          style={{color: colors.onSurface, flexShrink: 1}}>
          {connectedDevice?.name || 'Choose a device'}
        </AppText>
        <MaterialCommunityIcons
          name="chevron-down"
          size={20}
          color={colors.onSurfaceVariant}
        />
      </Pressable>
      {!!connectedDevice && (
        <IconButton
          icon={effectivelyMuted ? 'volume-off' : 'volume-high'}
          label={effectivelyMuted ? 'Restore volume' : 'Silence receiver'}
          contentColor={effectivelyMuted ? colors.primary : colors.onSurface}
          onPress={() => {
            const target = effectivelyMuted ? lastVolumeRef.current : 0;
            remotePlaybackManager.setVolume(target).catch(() => {});
          }}
        />
      )}
      <IconButton
        icon="dots-vertical"
        label="More options"
        contentColor={colors.onSurface}
        onPress={() => setMenuVisible(true)}
      />
      <RemoteSheet
        visible={menuVisible}
        title="Cast options"
        enableContentPanningGesture={false}
        onClose={() => setMenuVisible(false)}>
        <RemoteVolumeRow
          header={<RemoteSheetSectionLabel text="Volume" />}
        />
        <View style={{paddingHorizontal: 24, paddingBottom: 8, gap: 8}}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
              Volume boost
            </AppText>
            <AppText
              role="labelMedium"
              style={{
                color: volumeBoost > 1.01 ? '#FFB74D' : colors.onSurfaceVariant,
                fontVariant: ['tabular-nums'],
              }}>
              {volumeBoost > 1.01 ? `${Math.round(volumeBoost * 100)}%` : 'Off (100%)'}
            </AppText>
          </View>
          <View style={{flexDirection: 'row', gap: 8}}>
            {[1.0, 1.25, 1.5, 2.0].map(level => {
              const selected = Math.abs(volumeBoost - level) < 0.03;
              const isGain = level > 1.01;
              return (
                <Pressable
                  key={level}
                  accessibilityRole="button"
                  accessibilityLabel={`Cast volume boost ${Math.round(level * 100)} percent`}
                  onPress={() => {
                    remotePlaybackManager.applyVolumeBoost(level).catch(() => {});
                  }}
                  style={{
                    alignItems: 'center',
                    backgroundColor: selected
                      ? isGain
                        ? 'rgba(255, 183, 77, 0.22)'
                        : colors.primaryContainer
                      : colors.surfaceContainerHigh,
                    borderColor: selected
                      ? isGain
                        ? '#FFB74D'
                        : colors.primary
                      : 'transparent',
                    borderRadius: 12,
                    borderWidth: selected ? 1 : 0,
                    flex: 1,
                    paddingVertical: 8,
                  }}>
                  <AppText
                    role="labelSmall"
                    style={{
                      color: selected
                        ? isGain
                          ? '#FFB74D'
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
        </View>
        {onStopCasting && connectedDevice ? (
          <MenuRow
            icon="cast-off"
            title="Stop casting"
            detail="Disconnect and end playback on the receiver"
            onPress={() => {
              setMenuVisible(false);
              onStopCasting();
            }}
          />
        ) : null}
        {onSwitchToPhone ? (
          <MenuRow
            icon="cellphone-play"
            title="Watch on this phone"
            detail="Continue playback locally from the current timestamp"
            onPress={() => {
              setMenuVisible(false);
              onSwitchToPhone();
            }}
          />
        ) : null}
        <MenuRow
          icon="skip-next-circle-outline"
          title="Auto-play next episode"
          detail="Automatically advance to the next episode when playback ends"
          onPress={() => toggleAutoPlayNext(!autoPlayNext)}
          right={<M3Switch value={autoPlayNext} onChange={toggleAutoPlayNext} />}
        />
        <MenuRow
          icon="playlist-play"
          title="HLS for Google Cast"
          detail="Lets the Chromecast seek by itself. Applies to the next video or audio change."
          onPress={() => toggleCastHls(!castHls)}
          right={<M3Switch value={castHls} onChange={toggleCastHls} />}
        />
        <MenuRow
          icon="volume-vibrate"
          title="Volume keys control the TV"
          detail="Phone volume buttons change the receiver volume while AAK Stream is open."
          onPress={() => toggleVolumeKeys(!volumeKeys)}
          right={<M3Switch value={volumeKeys} onChange={toggleVolumeKeys} />}
        />
        <MenuRow
          icon="link-variant"
          title="Copy stream link"
          onPress={() => copy(remotePlaybackManager.getActiveStreamUrl(), 'stream link')}
        />
        <MenuRow
          icon="subtitles-outline"
          title="Copy subtitle link"
          onPress={() => copy(remotePlaybackManager.getActiveSubtitleUrl(), 'subtitle link')}
        />
      </RemoteSheet>
    </View>
  );
};

const M3Switch: React.FC<{value: boolean; onChange: (value: boolean) => void}> = ({
  value,
  onChange,
}) => {
  const colors = useM3Colors();
  const hostTheme = useM3HostTheme();
  return (
    <Host matchContents {...hostTheme}>
      <Switch
        value={value}
        onCheckedChange={onChange}
        colors={{
          checkedThumbColor: colors.onPrimary,
          checkedTrackColor: colors.primary,
          uncheckedThumbColor: colors.outline,
          uncheckedTrackColor: colors.surfaceContainerHighest,
          uncheckedBorderColor: colors.outline,
        }}
      />
    </Host>
  );
};

const MenuRow: React.FC<{
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  detail?: string;
  onPress: () => void;
  right?: React.ReactNode;
}> = ({icon, title, detail, onPress, right}) => {
  const colors = useM3Colors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      android_ripple={{color: rippleColor(colors.onSurfaceVariant), borderless: false}}
      style={{
        alignItems: 'center',
        borderRadius: 12,
        flexDirection: 'row',
        gap: 16,
        minHeight: 56,
        overflow: 'hidden',
        paddingHorizontal: 24,
        paddingVertical: 8,
      }}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.onSurfaceVariant} />
      <View style={{flex: 1}}>
        <AppText role="bodyLarge" style={{color: colors.onSurface}}>
          {title}
        </AppText>
        {detail ? (
          <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
};
