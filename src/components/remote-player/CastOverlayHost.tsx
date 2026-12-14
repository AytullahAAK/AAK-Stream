import type {NavigationContainerRefWithCurrent} from '@react-navigation/native';
import React, {useCallback, useEffect, useRef} from 'react';
import {Modal, Pressable, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import GoogleCast, {
  useCastDevice,
  useRemoteMediaClient,
} from 'react-native-google-cast';
import type {RootStackParamList} from '../../App';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {isRemotePlaybackCanceled} from '../../lib/remote/remotePlaybackErrors';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {isTV} from '../../lib/tv';
import {getEpisodeIdentity} from '../../lib/utils/episodeIdentity';
import useContinueWatchingStore from '../../lib/zustand/continueWatchingStore';
import useContentStore from '../../lib/zustand/contentStore';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getLiquidGlassBorderColor} from '../ui/LiquidGlassBackdrop';
import {CastFloatingBubble} from './CastFloatingBubble';
import {RemotePlayerScreen} from './RemotePlayerScreen';

interface CastOverlayHostProps {
  currentRouteName?: string;
  navigationRef: NavigationContainerRefWithCurrent<RootStackParamList>;
}

/**
 * Global host for the Messenger-style minimized Cast bubble, the floating Cast
 * Player popup window, and background Google Cast progress/session listeners
 * when the Player screen is closed while browsing.
 */
export const CastOverlayHost: React.FC<CastOverlayHostProps> = ({
  currentRouteName,
  navigationRef,
}) => {
  const colors = useM3Colors();
  const connectedDevice = useRemoteStore(state => state.connectedDevice);
  const status = useRemoteStore(state => state.status);
  const currentTime = useRemoteStore(state => state.currentTime);
  const duration = useRemoteStore(state => state.duration);
  const isCastPopupVisible = useRemoteStore(state => state.isCastPopupVisible);
  const activeCastParams = useRemoteStore(state => state.activeCastParams);
  const activeEpisodeSnapshot = useRemoteStore(
    state => state.activeEpisodeSnapshot,
  );

  const remoteMediaClient = useRemoteMediaClient({
    ignoreSessionUpdatesInBackground: false,
  });
  const castDevice = useCastDevice({ignoreSessionUpdatesInBackground: false});
  const wasConnectedRef = useRef(false);

  const isPlayerRoute = currentRouteName === 'Player';

  useEffect(() => {
    if (isTV) return;
    if (castDevice && !useRemoteStore.getState().connectedDevice) {
      useRemoteStore.getState().setConnectedDevice({
        id: castDevice.deviceId,
        name: castDevice.friendlyName || 'Chromecast',
        type: 'cast',
        model: castDevice.modelName || undefined,
      });
    }
    if (remoteMediaClient) {
      remotePlaybackManager.initCastClient(remoteMediaClient);
      wasConnectedRef.current = true;
      remotePlaybackManager.clearEnding();
    }
  }, [castDevice, remoteMediaClient]);

  // Maintain Cast progress & status listeners globally whenever Player screen is closed.
  useEffect(() => {
    if (isTV || isPlayerRoute || !remoteMediaClient) return;

    const payloadSourceType =
      remotePlaybackManager.getActivePayload()?.sourceType;
    const subProgress = remoteMediaClient.onMediaProgressUpdated(
      (progress, dur) => {
        if (
          remotePlaybackManager.isEnding() ||
          remotePlaybackManager.isReloading()
        ) {
          return;
        }
        const timeline = remotePlaybackManager.mapTimeline(progress, dur);
        if (timeline.duration > 0) {
          useRemoteStore
            .getState()
            .setTimeline(timeline.position, timeline.duration);
        }
      },
      1,
    );

    const subStatus = remoteMediaClient.onMediaStatusUpdated(mediaStatus =>
      remotePlaybackManager.handleCastStatus(mediaStatus, payloadSourceType),
    );

    const subEnded = GoogleCast.getSessionManager().onSessionEnded(() => {
      if (remotePlaybackManager.isEnding()) return;
      if (useRemoteStore.getState().connectedDevice?.type === 'cast') {
        useRemoteStore.getState().setCastPopupVisible(false);
        remotePlaybackManager.stop().catch(() => {});
      }
    });

    return () => {
      subProgress.remove();
      subStatus.remove();
      subEnded.remove();
    };
  }, [isPlayerRoute, remoteMediaClient]);

  // Keep Continue Watching updated while casting from the minimized bubble/popup.
  useEffect(() => {
    if (isTV || isPlayerRoute || !connectedDevice) return;
    const continueWatchingId =
      activeCastParams?.infoUrl || activeEpisodeSnapshot?.link;
    if (!continueWatchingId) return;

    let lastSavedAt = 0;
    const unsub = useRemoteStore.subscribe((state, prev) => {
      if (
        state.pendingSeek ||
        state.duration <= 0 ||
        (state.status !== 'playing' &&
          state.status !== 'paused' &&
          state.status !== 'stopped')
      ) {
        return;
      }
      if (
        state.currentTime === prev.currentTime &&
        state.status === prev.status
      ) {
        return;
      }
      const now = Date.now();
      if (state.status === 'playing' && now - lastSavedAt < 4000) return;
      lastSavedAt = now;

      const store = useContinueWatchingStore.getState();
      const providerVal =
        activeCastParams?.providerValue ||
        useContentStore.getState().provider?.value ||
        '';
      store.upsertItem({
        id: continueWatchingId,
        infoUrl: activeCastParams?.infoUrl || continueWatchingId,
        title: activeCastParams?.primaryTitle || 'AAK Stream Media',
        episodeTitle:
          activeEpisodeSnapshot?.title || activeCastParams?.secondaryTitle,
        seasonTitle: activeCastParams?.secondaryTitle,
        type: activeCastParams?.type,
        poster: activeCastParams?.poster?.poster,
        background:
          activeCastParams?.poster?.background ||
          activeCastParams?.poster?.poster,
        providerValue: providerVal,
        episode: activeEpisodeSnapshot || {
          title:
            activeCastParams?.secondaryTitle ||
            activeCastParams?.primaryTitle ||
            '',
          link: activeEpisodeSnapshot?.link || continueWatchingId,
        },
        position: state.currentTime,
        duration: state.duration,
        updatedAt: now,
      });
    });

    return unsub;
  }, [activeCastParams, activeEpisodeSnapshot, connectedDevice, isPlayerRoute]);

  const minimizePopup = useCallback(() => {
    const store = useRemoteStore.getState();
    store.setMinimizedToBubble(true);
    store.setCastPopupVisible(false);
  }, []);

  const stopCasting = useCallback(() => {
    const store = useRemoteStore.getState();
    store.setMinimizedToBubble(false);
    store.setCastPopupVisible(false);
    remotePlaybackManager.stop().catch(() => {});
  }, []);

  const openPopup = useCallback(() => {
    const store = useRemoteStore.getState();
    store.setMinimizedToBubble(true);
    store.setCastPopupVisible(true);
  }, []);

  const switchToPhone = useCallback(() => {
    const store = useRemoteStore.getState();
    const resumeAt = store.currentTime;
    const params = store.activeCastParams;
    const episode = store.activeEpisodeSnapshot;
    const dur = store.duration;

    if (params && dur > 0 && resumeAt > 5) {
      const continueWatchingId = params.infoUrl || episode?.link;
      if (continueWatchingId) {
        useContinueWatchingStore.getState().upsertItem({
          id: continueWatchingId,
          infoUrl: params.infoUrl || continueWatchingId,
          title: params.primaryTitle || 'AAK Stream Media',
          episodeTitle: episode?.title || params.secondaryTitle,
          seasonTitle: params.secondaryTitle,
          type: params.type,
          poster: params.poster?.poster,
          background: params.poster?.background || params.poster?.poster,
          providerValue:
            params.providerValue ||
            useContentStore.getState().provider?.value ||
            '',
          episode: episode || {
            title: params.secondaryTitle || params.primaryTitle || '',
            link: episode?.link || continueWatchingId,
          },
          position: resumeAt,
          duration: dur,
          updatedAt: Date.now(),
        });
      }
    }

    store.setMinimizedToBubble(false);
    store.setCastPopupVisible(false);
    remotePlaybackManager.stop().catch(() => {});

    if (params && navigationRef.isReady()) {
      navigationRef.navigate('Player', {
        ...params,
        alwaysCast: false,
        forceLocal: true,
      } as any);
    }
  }, [navigationRef]);

  const activePayload = remotePlaybackManager.getActivePayload();
  const artwork =
    activePayload?.artwork ||
    activeCastParams?.poster?.poster ||
    activeCastParams?.poster?.background;
  const title =
    activePayload?.title || activeCastParams?.primaryTitle || 'Casting';
  const subtitle =
    activePayload?.subtitle ||
    activeEpisodeSnapshot?.title ||
    activeCastParams?.secondaryTitle;
  const poster =
    activeCastParams?.poster?.poster || activePayload?.artwork;
  const backdrop =
    activeCastParams?.poster?.background || activePayload?.artwork;

  const episodes: any[] | undefined = activeCastParams?.episodeList;
  const activeEpisodeIndex =
    Array.isArray(episodes) && activeEpisodeSnapshot
      ? episodes.findIndex(
          ep =>
            getEpisodeIdentity(ep) === getEpisodeIdentity(activeEpisodeSnapshot),
        )
      : undefined;

  const handleSelectEpisode = useCallback(
    (index: number) => {
      const ep = activeCastParams?.episodeList?.[index];
      if (!ep || !navigationRef.isReady()) return;
      useRemoteStore.getState().setCastPopupVisible(false);
      navigationRef.navigate('Player', {
        ...activeCastParams,
        id: ep.link,
        linkIndex: index,
        secondaryTitle: ep.title,
        alwaysCast: true,
        forceLocal: false,
      } as any);
    },
    [activeCastParams, navigationRef],
  );

  const hasActiveSession =
    Boolean(connectedDevice) &&
    (status !== 'idle' || Boolean(activePayload) || Boolean(activeCastParams));

  const showBubble =
    !isTV && !isPlayerRoute && hasActiveSession && !isCastPopupVisible;
  const showPopup =
    !isTV && !isPlayerRoute && hasActiveSession && isCastPopupVisible;

  return (
    <>
      <CastFloatingBubble
        visible={showBubble}
        artwork={artwork}
        title={title}
        status={status}
        progressRatio={duration > 0 ? Math.min(1, currentTime / duration) : 0}
        accentColor={colors.primary}
        onPress={openPopup}
        onDismiss={stopCasting}
      />

      <Modal
        transparent
        visible={showPopup}
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={minimizePopup}>
        <GestureHandlerRootView style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minimize cast popup"
            onPress={minimizePopup}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.popupWindow,
              {
                borderColor: getLiquidGlassBorderColor(true),
              },
            ]}>
            <RemotePlayerScreen
              popupMode={true}
              title={title}
              subtitle={subtitle}
              poster={poster}
              backdrop={backdrop}
              onBack={minimizePopup}
              onStopCasting={stopCasting}
              onSwitchToPhone={activeCastParams ? switchToPhone : undefined}
              episodes={episodes}
              activeEpisodeIndex={
                activeEpisodeIndex !== undefined && activeEpisodeIndex >= 0
                  ? activeEpisodeIndex
                  : undefined
              }
              onSelectEpisode={handleSelectEpisode}
              onSelectAudio={track => {
                remotePlaybackManager.switchAudioTrack(track).catch(err => {
                  if (!isRemotePlaybackCanceled(err)) {
                    useRemoteStore
                      .getState()
                      .setErrorMessage(
                        err?.message || 'Unable to switch audio track',
                      );
                  }
                });
              }}
              onSelectSubtitle={sub => {
                remotePlaybackManager.setActiveSubtitleTrack(sub?.id).catch(err => {
                  if (!isRemotePlaybackCanceled(err)) {
                    useRemoteStore
                      .getState()
                      .setErrorMessage(
                        err?.message || 'Unable to switch subtitle track',
                      );
                  }
                });
              }}
              onSelectQuality={q => {
                const sourceUrl = /^(https?:|content:|file:|\/)/i.test(q.id)
                  ? q.id
                  : undefined;
                remotePlaybackManager
                  .switchQuality(q, sourceUrl)
                  .catch(err => {
                    if (!isRemotePlaybackCanceled(err)) {
                      useRemoteStore
                        .getState()
                        .setErrorMessage(
                          err?.message || 'Unable to change remote quality',
                        );
                    }
                  });
              }}
            />
          </View>
        </GestureHandlerRootView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 12, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 28,
  },
  popupWindow: {
    width: '100%',
    maxWidth: 460,
    height: '88%',
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#0C1018',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 14},
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 24,
  },
});
