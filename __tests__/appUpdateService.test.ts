const mockMemCache = new Map<string, any>();
const mockMemMain = new Map<string, any>();
let mockActivated = true;
let mockAutoCheck = true;
let mockChannel: 'stable' | 'beta' = 'stable';

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  Linking: {openURL: jest.fn()},
  ToastAndroid: {show: jest.fn(), SHORT: 0},
  NativeModules: {
    ApkVerification: {
      verifyApk: jest.fn(),
      cleanupStaleUpdateApks: jest.fn(async () => 0),
    },
  },
}));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '5.5.0',
  nativeBuildVersion: '221',
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {version: '5.5.0', extra: {isPlayStore: false}}},
}));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  downloadFile: jest.fn(),
  stopDownload: jest.fn(),
  exists: jest.fn(async () => false),
  unlink: jest.fn(async () => undefined),
}));

jest.mock('../src/lib/tv', () => ({isTV: false}));

jest.mock('../src/lib/activation/deviceActivation', () => ({
  useActivationStore: {
    getState: () => ({activated: mockActivated}),
  },
}));

jest.mock('../src/lib/storage', () => ({
  cacheStorage: {
    getString: (k: string) => mockMemCache.get(k),
    setString: (k: string, v: string) => mockMemCache.set(k, v),
    getNumber: (k: string) => mockMemCache.get(k),
    setNumber: (k: string, v: number) => mockMemCache.set(k, v),
    getObject: (k: string) => mockMemCache.get(k),
    setObject: (k: string, v: any) => mockMemCache.set(k, v),
  },
  mainStorage: {
    getString: (k: string) => mockMemMain.get(k),
    setString: (k: string, v: string) => mockMemMain.set(k, v),
    delete: (k: string) => mockMemMain.delete(k),
  },
  settingsStorage: {
    isAutoCheckUpdateEnabled: () => mockAutoCheck,
    getUpdateChannel: () => mockChannel,
    setUpdateChannel: (c: 'stable' | 'beta') => {
      mockChannel = c;
    },
    isAutoDownloadEnabled: () => true,
  },
}));

jest.mock('../src/lib/services/Notification', () => ({
  notificationService: {
    ensureDownloadPermission: jest.fn(async () => false),
    displayUpdateNotification: jest.fn(async () => {}),
    cancelNotification: jest.fn(async () => {}),
    hasUnknownAppSourcesPermission: jest.fn(async () => true),
    requestUnknownAppSourcesPermission: jest.fn(async () => true),
    launchApkInstaller: jest.fn(async () => {}),
  },
}));

let mockActiveDialog: any;

jest.mock('../src/lib/zustand/appDialogStore', () => ({
  __esModule: true,
  default: {
    getState: () => ({dialog: mockActiveDialog}),
  },
  showAppDialog: jest.fn((dialog: any) => {
    mockActiveDialog = dialog;
  }),
}));

import {NativeModules} from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {
  AAK_GITHUB_RELEASES_API,
  AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
  evaluateAvailableUpdate,
  selectAakReleaseAsset,
  type AppRelease,
} from '../src/lib/services/appUpdateReleases';
import {
  checkForAppUpdate,
  downloadAndInstallUpdate,
  fetchGithubReleasesWithEtag,
  handleUpdateChannelChange,
  resolveExpectedSha256,
  skipUpdateVersion,
} from '../src/lib/services/appUpdateService';
import {PINNED_RELEASE_CERT_SHA256} from '../src/lib/services/apkVerification';
import {useAppUpdateStore} from '../src/lib/zustand/appUpdateStore';

const makeRelease = (overrides: Partial<AppRelease> = {}): AppRelease => ({
  tag_name: 'v5.6.0',
  name: 'AAK Stream v5.6.0',
  draft: false,
  prerelease: false,
  published_at: '2026-11-28T12:00:00Z',
  body: '### Changelog\n- Faster playback startup\n- Version Code: 222',
  html_url: 'https://github.com/AytullahAAK/AAK-Stream/releases/tag/v5.6.0',
  assets: [
    {
      name: 'aak-stream-v5.6.0.apk',
      browser_download_url: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.6.0/aak-stream-v5.6.0.apk`,
      size: 64 * 1024 * 1024,
      digest: `sha256:${'a'.repeat(64)}`,
    },
  ],
  ...overrides,
});

describe('Update Phase 2 — GitHub Releases Client, ETag Cache & Store', () => {
  beforeEach(() => {
    mockMemCache.clear();
    mockMemMain.clear();
    mockActivated = true;
    mockAutoCheck = true;
    mockChannel = 'stable';
    mockActiveDialog = undefined;
    useAppUpdateStore.getState().setUpToDate(0);
    jest.clearAllMocks();
  });

  it('points to the official AytullahAAK/AAK-Stream Releases API', () => {
    expect(AAK_GITHUB_RELEASES_API).toBe(
      'https://api.github.com/repos/AytullahAAK/AAK-Stream/releases',
    );
  });

  it('selects only trusted AAK-Stream APK assets and extracts sha256 digest', () => {
    const valid = makeRelease();
    const selected = selectAakReleaseAsset(valid, false);
    expect(selected).toEqual({
      assetName: 'aak-stream-v5.6.0.apk',
      downloadUrl: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.6.0/aak-stream-v5.6.0.apk`,
      sizeBytes: 64 * 1024 * 1024,
      expectedSha256: 'a'.repeat(64),
      checksumAssetUrl: undefined,
    });

    const untrusted = makeRelease({
      assets: [
        {
          name: 'aak-stream-v5.6.0.apk',
          browser_download_url: 'https://evil.example.com/fake.apk',
          size: 1234,
        },
      ],
    });
    expect(selectAakReleaseAsset(untrusted, false)).toBeUndefined();
  });

  it('filters Stable vs Beta channels and blocks equal or downgrade versions/versionCodes', () => {
    const betaRelease = makeRelease({
      tag_name: 'v5.7.0-beta.1',
      name: 'AAK Stream v5.7.0 Beta 1',
      prerelease: true,
      body: 'Version Code: 225',
      assets: [
        {
          name: 'aak-stream-v5.7.0-beta.1.apk',
          browser_download_url: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.7.0-beta.1/aak-stream-v5.7.0-beta.1.apk`,
          size: 5000,
        },
      ],
    });
    const downgradeVersionCode = makeRelease({
      tag_name: 'v5.6.0',
      body: 'Version Code: 220',
    });
    const sameVersion = makeRelease({
      tag_name: 'v5.5.0',
      body: 'Version Code: 221',
    });
    const validStable = makeRelease();

    // Stable ignores beta + blocks versionCode 220 + blocks same v5.5.0
    const pickedStable = evaluateAvailableUpdate(
      [betaRelease, downgradeVersionCode, sameVersion, validStable],
      {
        installedVersion: '5.5.0',
        installedVersionCode: 221,
        beta: false,
        isTV: false,
      },
    );
    expect(pickedStable?.tagName).toBe('v5.6.0');
    expect(pickedStable?.changelog).toContain('Faster playback startup');

    // Beta includes v5.7.0-beta.1 when beta=true
    const pickedBeta = evaluateAvailableUpdate([betaRelease, validStable], {
      installedVersion: '5.5.0',
      installedVersionCode: 221,
      beta: true,
      isTV: false,
    });
    expect(pickedBeta?.tagName).toBe('v5.7.0-beta.1');
    expect(pickedBeta?.prerelease).toBe(true);
  });

  it('uses ETag conditional requests (If-None-Match -> 304) and enforces 8h startup cooldown', async () => {
    const releasesPayload = [makeRelease()];
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        headers: {get: (h: string) => (h.toLowerCase() === 'etag' ? 'W/"abc123"' : null)},
        json: async () => releasesPayload,
      })
      .mockResolvedValueOnce({
        status: 304,
        ok: false,
        headers: {get: () => null},
      });

    // 1st call: manual check -> fetches 200 OK & caches ETag + releases
    const first = await checkForAppUpdate({force: true, fetchImpl: fetchMock as any});
    expect(first.status).toBe('available');
    expect(first.update?.version).toBe('5.6.0');
    expect(useAppUpdateStore.getState().status).toBe('available');

    // Startup check immediately after hits cooldown (0 network calls)
    const cooldownRes = await checkForAppUpdate({force: false, fetchImpl: fetchMock as any});
    expect(cooldownRes.status).toBe('cooldown');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Next forced ETag fetch sends If-None-Match and reuses cache cleanly on 304
    const etagRes = await fetchGithubReleasesWithEtag({fetchImpl: fetchMock as any});
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers['If-None-Match']).toBe('W/"abc123"');
    expect(etagRes.fromCache).toBe(true);
    expect(etagRes.releases).toHaveLength(1);
  });

  it('skips startup check when Device Activation is not complete & respects skipped tag', async () => {
    mockActivated = false;
    const unactivated = await checkForAppUpdate({force: false});
    expect(unactivated.status).toBe('skipped');

    mockActivated = true;
    skipUpdateVersion('v5.6.0');
    const fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: {get: () => null},
      json: async () => [makeRelease()],
    });
    const skippedRes = await checkForAppUpdate({force: false, fetchImpl: fetchMock as any});
    expect(skippedRes.status).toBe('up_to_date');
  });

  it('rejects downloaded APK when metadata versionName or versionCode mismatches actual APK archive', async () => {
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.downloadFile as jest.Mock).mockReturnValue({
      jobId: 42,
      promise: Promise.resolve({statusCode: 200, bytesWritten: 64 * 1024 * 1024}),
    });

    // Archive passes native cert/package check, but claims versionName 5.5.1 while release says 5.6.0
    (NativeModules.ApkVerification.verifyApk as jest.Mock).mockResolvedValueOnce({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 222,
      versionName: '5.5.1',
      sha256: 'a'.repeat(64),
      signerSha256: PINNED_RELEASE_CERT_SHA256,
      isDebugBuild: false,
    });

    const releaseUpdate = evaluateAvailableUpdate([makeRelease()], {
      installedVersion: '5.5.0',
      installedVersionCode: 221,
      beta: false,
      isTV: false,
    })!;

    await downloadAndInstallUpdate(releaseUpdate);
    expect(useAppUpdateStore.getState().status).toBe('error');
    expect(useAppUpdateStore.getState().errorMessage).toMatch(/version mismatch/i);
    expect(RNFS.unlink).toHaveBeenCalled();

    // Now versionName matches (5.6.0) but versionCode (223) != metadata Version Code (222)
    jest.clearAllMocks();
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.downloadFile as jest.Mock).mockReturnValue({
      jobId: 43,
      promise: Promise.resolve({statusCode: 200, bytesWritten: 64 * 1024 * 1024}),
    });
    (NativeModules.ApkVerification.verifyApk as jest.Mock).mockResolvedValueOnce({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 223,
      versionName: '5.6.0',
      sha256: 'a'.repeat(64),
      signerSha256: PINNED_RELEASE_CERT_SHA256,
      isDebugBuild: false,
    });

    await downloadAndInstallUpdate(releaseUpdate);
    expect(useAppUpdateStore.getState().status).toBe('error');
    expect(useAppUpdateStore.getState().errorMessage).toMatch(/version code mismatch/i);
    expect(RNFS.unlink).toHaveBeenCalled();
  });

  it('refuses silent bypass when companion .sha256 asset fails to load or parse', async () => {
    const updateWithChecksumAsset = evaluateAvailableUpdate(
      [
        makeRelease({
          assets: [
            {
              name: 'aak-stream-v5.6.0.apk',
              browser_download_url: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.6.0/aak-stream-v5.6.0.apk`,
              size: 10000,
            },
            {
              name: 'aak-stream-v5.6.0.apk.sha256',
              browser_download_url: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.6.0/aak-stream-v5.6.0.apk.sha256`,
              size: 120,
            },
          ],
        }),
      ],
      {installedVersion: '5.5.0', installedVersionCode: 221, beta: false, isTV: false},
    )!;

    const failFetch = jest.fn().mockResolvedValue({ok: false, status: 404});
    await expect(
      resolveExpectedSha256(updateWithChecksumAsset, failFetch as any),
    ).rejects.toThrow(/Failed to load release SHA-256/i);
  });

  it('refreshes and clears stale Beta update immediately when switching back to Stable channel', async () => {
    const betaOnlyRelease = makeRelease({
      tag_name: 'v5.7.0-beta.1',
      name: 'AAK Stream v5.7.0 Beta 1',
      prerelease: true,
      body: 'Version Code: 225',
    });

    const fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: {get: () => null},
      json: async () => [betaOnlyRelease],
    });

    mockChannel = 'beta';
    const betaOutcome = await checkForAppUpdate({force: true, fetchImpl: fetchMock as any});
    expect(betaOutcome.status).toBe('available');
    expect(useAppUpdateStore.getState().availableUpdate?.tagName).toBe('v5.7.0-beta.1');

    const stableOutcome = await handleUpdateChannelChange('stable', fetchMock as any);
    expect(stableOutcome.status).toBe('up_to_date');
    expect(useAppUpdateStore.getState().status).toBe('up_to_date');
    expect(useAppUpdateStore.getState().availableUpdate).toBeNull();
  });

  it('handles HTTP 404 and HTTP 429 rate-limit responses cleanly', async () => {
    const fetch404 = jest.fn().mockResolvedValue({
      status: 404,
      ok: false,
      headers: {get: () => null},
    });
    const res404 = await checkForAppUpdate({force: true, fetchImpl: fetch404 as any});
    expect(res404.status).toBe('error');
    expect(res404.errorMessage).toMatch(/No public AAK Stream releases found/i);

    const fetch429 = jest.fn().mockResolvedValue({
      status: 429,
      ok: false,
      headers: {get: () => '0'},
    });
    const res429 = await checkForAppUpdate({force: true, fetchImpl: fetch429 as any});
    expect(res429.status).toBe('error');
    expect(res429.errorMessage).toMatch(/rate limit/i);
  });
});
