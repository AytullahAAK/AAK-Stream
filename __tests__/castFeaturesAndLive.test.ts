import {beforeEach, describe, expect, it, jest} from '@jest/globals';

const mockVegaLoad = jest.fn(async () => {});
const mockVegaDisconnect = jest.fn(async () => {});

jest.mock('../src/lib/remote/vegaCastService', () => ({
  vegaCastService: {
    load: (...args: any[]) => mockVegaLoad(...args),
    disconnect: (...args: any[]) => mockVegaDisconnect(...args),
  },
}));
jest.mock('../src/lib/torrentManager', () => ({torrentManager: {}}));
jest.mock('../src/lib/storage/StorageService', () => ({
  mainStorage: {
    getBool: (_key: string, fallback?: boolean) => fallback ?? false,
    setBool: () => {},
  },
}));
jest.mock('../src/lib/tv', () => ({isTV: false}));
jest.mock('../src/lib/services/cookieManager', () => ({
  getCookieHeader: jest.fn(async () => ''),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'uuid-test-1'),
}));
const mockLoadMedia = jest.fn(async () => {});
const mockClient = {
  loadMedia: (...args: any[]) => mockLoadMedia(...args),
  setActiveTrackIds: jest.fn(async () => {}),
};

jest.mock('react-native-google-cast', () => ({
  __esModule: true,
  MediaPlayerState: {PLAYING: 'PLAYING', PAUSED: 'PAUSED', BUFFERING: 'BUFFERING', LOADING: 'LOADING', IDLE: 'IDLE'},
  MediaPlayerIdleReason: {ERROR: 'ERROR', INTERRUPTED: 'INTERRUPTED', FINISHED: 'FINISHED'},
  default: {
    getSessionManager: (() => {
      const sessionManager = {
        getCurrentCastSession: jest.fn(async () => ({
          client: mockClient,
          getCastDevice: async () => ({ipAddress: '192.168.1.20'}),
        })),
        endCurrentSession: jest.fn(async () => {}),
      };
      return () => sessionManager;
    })(),
  },
}));
jest.mock('../src/lib/remote/remoteDeliveryService', () => ({
  remoteDeliveryService: {
    onMediaAction: jest.fn(),
    inspectTracks: jest.fn(),
    prepareStream: jest.fn(),
    prepareSubtitle: jest.fn(async () => {}),
    cleanupSession: jest.fn(async () => {}),
    retireSessionWhenReady: jest.fn(async () => {}),
    startForegroundService: jest.fn(async () => {}),
    stopForegroundService: jest.fn(async () => {}),
    stopServer: jest.fn(async () => {}),
    updateMediaPlayback: jest.fn(async () => {}),
  },
}));
jest.mock('../src/lib/remote/dlnaService', () => ({
  dlnaService: {
    setOnUriObserved: jest.fn(),
    loadMedia: jest.fn(async () => {}),
    seek: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
    stopPolling: jest.fn(),
  },
}));

import {remotePlaybackManager} from '../src/lib/remote/remotePlaybackManager';
import {remoteDeliveryService} from '../src/lib/remote/remoteDeliveryService';
import {useRemoteStore} from '../src/lib/remote/remoteStore';

describe('Cast volume boost, live channels, ClearKey, and minimized bubble state', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await remotePlaybackManager.stop();
  });

  it('tracks minimized Cast bubble popup state and clears it cleanly on resetSession', () => {
    const store = useRemoteStore.getState();
    store.setActiveCastContext({
      playerParams: {linkIndex: 2, primaryTitle: 'Live Cricket'},
      activeEpisode: {title: 'Match 1', link: 'https://live.example/match.m3u8'},
    });
    store.setMinimizedToBubble(true);
    store.setCastPopupVisible(true);

    expect(useRemoteStore.getState().minimizedToBubble).toBe(true);
    expect(useRemoteStore.getState().isCastPopupVisible).toBe(true);
    expect(useRemoteStore.getState().activeCastParams?.linkIndex).toBe(2);
    expect(useRemoteStore.getState().activeEpisodeSnapshot?.title).toBe('Match 1');

    useRemoteStore.getState().resetSession();
    expect(useRemoteStore.getState().minimizedToBubble).toBe(false);
    expect(useRemoteStore.getState().isCastPopupVisible).toBe(false);
    expect(useRemoteStore.getState().activeCastParams).toBeNull();
    expect(useRemoteStore.getState().activeEpisodeSnapshot).toBeNull();
  });

  it('applies in-app software volumeBoost for Vega Cast instead of throwing', async () => {
    const vegaDevice = {id: 'vc1', name: 'Living Room TV', type: 'vega-cast' as const};
    useRemoteStore.getState().setConnectedDevice(vegaDevice);
    await remotePlaybackManager.startRemotePlayback(vegaDevice, {
      sourceUrl: 'https://cdn.example.com/movie.mp4',
      title: 'Action Movie',
    });

    await remotePlaybackManager.applyVolumeBoost(1.5);
    expect(useRemoteStore.getState().volumeBoost).toBe(1.5);
    expect(mockVegaLoad).toHaveBeenCalledTimes(2);
  });

  it('routes non-DRM live HLS channels cleanly with streamType live and header proxy on Chromecast', async () => {
    remotePlaybackManager.initCastClient(mockClient as any);

    (remoteDeliveryService.inspectTracks as jest.Mock).mockResolvedValue({
      audioTracks: [{id: '0', index: 0, language: 'und', title: 'Default', isSelected: true}],
      subtitleTracks: [],
      durationSeconds: 0,
      hasVideo: true,
      isLive: true,
    });
    (remoteDeliveryService.prepareStream as jest.Mock).mockResolvedValue({
      sessionId: 's1',
      streamUrl: 'http://192.168.1.5:9090/hls/s1/abc/index.m3u8',
      baseUrl: 'http://192.168.1.5:9090',
      mimeType: 'application/vnd.apple.mpegurl',
      timelineOffsetSeconds: 0,
      durationSeconds: 0,
      isLive: true,
    });

    const castDevice = {id: 'cc1', name: 'Chromecast', type: 'cast' as const};
    await remotePlaybackManager.startRemotePlayback(castDevice, {
      sourceUrl: 'https://sports.example.com/live/channel.m3u8',
      sourceType: 'm3u8',
      title: 'Live Sports Channel',
      headers: {Referer: 'https://sports.example.com/'},
      isLive: true,
    });

    expect(remoteDeliveryService.prepareStream).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'proxy',
        isLive: true,
        preBufferLimitBytes: -1,
        sourceUrl: 'https://sports.example.com/live/channel.m3u8',
      }),
    );
    expect(mockLoadMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaInfo: expect.objectContaining({
          streamType: 'live',
          contentUrl: 'http://192.168.1.5:9090/hls/s1/abc/index.m3u8',
        }),
      }),
    );
  });

  it('passes ClearKey decryptionKey into FFmpeg remux when casting ClearKey HLS/MP4', async () => {
    remotePlaybackManager.initCastClient(mockClient as any);

    (remoteDeliveryService.inspectTracks as jest.Mock).mockResolvedValue({
      audioTracks: [{id: '0', index: 0, language: 'und', title: 'Default', isSelected: true}],
      subtitleTracks: [],
      durationSeconds: 0,
      hasVideo: true,
      isLive: true,
    });
    (remoteDeliveryService.prepareStream as jest.Mock).mockResolvedValue({
      sessionId: 's2',
      streamUrl: 'http://192.168.1.5:9090/ffmpeg/s2/stream.mp4',
      baseUrl: 'http://192.168.1.5:9090',
      mimeType: 'video/mp4',
      timelineOffsetSeconds: 0,
      durationSeconds: 0,
      isLive: true,
    });

    const castDevice = {id: 'cc1', name: 'Chromecast', type: 'cast' as const};
    await remotePlaybackManager.startRemotePlayback(castDevice, {
      sourceUrl: 'https://tv.example.com/live/stream.m3u8',
      sourceType: 'm3u8',
      title: 'ClearKey Live TV',
      isLive: true,
      drm: {
        type: 'clearkey',
        clearKeys: {'0123456789abcdef0123456789abcdef': 'fedcba9876543210fedcba9876543210'},
      },
    });

    expect(remoteDeliveryService.prepareStream).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'ffmpeg',
        decryptionKey: 'fedcba9876543210fedcba9876543210',
      }),
    );
  });

  it('routes non-live VOD Cast movies through disk pre-buffer proxy by default (unlimited = 0)', async () => {
    remotePlaybackManager.initCastClient(mockClient as any);

    (remoteDeliveryService.inspectTracks as jest.Mock).mockResolvedValue({
      audioTracks: [{id: '0', index: 0, language: 'und', title: 'Default', isSelected: true}],
      subtitleTracks: [],
      durationSeconds: 7200,
      hasVideo: true,
      isLive: false,
    });
    (remoteDeliveryService.prepareStream as jest.Mock).mockResolvedValue({
      sessionId: 's3',
      streamUrl: 'http://192.168.1.5:9090/proxy/s3/stream',
      baseUrl: 'http://192.168.1.5:9090',
      mimeType: 'video/mp4',
      timelineOffsetSeconds: 0,
      durationSeconds: 7200,
      byteRangeSeek: true,
      isLive: false,
    });

    const castDevice = {id: 'cc1', name: 'Chromecast', type: 'cast' as const};
    await remotePlaybackManager.startRemotePlayback(castDevice, {
      sourceUrl: 'https://cdn.example.com/movies/full-feature.mp4',
      title: 'Full Feature Film',
      duration: 7200,
    });

    expect(remoteDeliveryService.prepareStream).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'proxy',
        isLive: false,
        preBufferLimitBytes: 0,
        sourceUrl: 'https://cdn.example.com/movies/full-feature.mp4',
      }),
    );
    expect(mockLoadMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaInfo: expect.objectContaining({
          streamType: 'buffered',
          contentUrl: 'http://192.168.1.5:9090/proxy/s3/stream',
        }),
      }),
    );
  });
});
