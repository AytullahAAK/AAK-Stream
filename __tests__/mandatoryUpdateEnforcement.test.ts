const mockMemCache = new Map<string, any>();
const mockMemMain = new Map<string, any>();
let mockActivated = true;
let mockAutoCheck = true;
let mockAutoDownload = true;
let mockChannel: 'stable' | 'beta' = 'stable';
let mockInstalledVersion = '5.5.0';
let mockInstalledCode = '221';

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
  get nativeApplicationVersion() {
    return mockInstalledVersion;
  },
  get nativeBuildVersion() {
    return mockInstalledCode;
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      get version() {
        return mockInstalledVersion;
      },
      extra: {isPlayStore: false},
    },
  },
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
    isAutoDownloadEnabled: () => mockAutoDownload,
  },
}));

const mockDismissDialog = jest.fn();
const mockShowAppDialog = jest.fn();
let mockDialogState: any;

jest.mock('../src/lib/zustand/appDialogStore', () => ({
  __esModule: true,
  default: {
    getState: () => ({
      dialog: mockDialogState,
      dismissDialog: mockDismissDialog,
    }),
  },
  showAppDialog: (...args: any[]) => mockShowAppDialog(...args),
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

import {Linking, NativeModules} from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {
  parseReleasePolicyMetadata,
} from '../src/lib/services/appUpdatePolicy';
import {
  AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
  evaluateAvailableUpdate,
  type AppRelease,
} from '../src/lib/services/appUpdateReleases';
import {
  checkForAppUpdate,
  downloadAndInstallUpdate,
  hasUnmetPersistedMandatoryUpdate,
  hydrateUpdateEnforcementState,
  promptAvailableUpdateDialog,
  readPersistedMandatoryPolicy,
  recheckUpdateEnforcementOnResume,
  skipUpdateVersion,
} from '../src/lib/services/appUpdateService';
import {PINNED_RELEASE_CERT_SHA256} from '../src/lib/services/apkVerification';
import {useAppUpdateStore} from '../src/lib/zustand/appUpdateStore';

const makeRelease = (overrides: Partial<AppRelease> = {}): AppRelease => ({
  tag_name: 'v5.6.0',
  name: 'AAK Stream v5.6.0',
  draft: false,
  prerelease: false,
  published_at: '2026-12-01T12:00:00Z',
  body: '### Changelog\n- Mandatory security update\n- Version Code: 222\n- Mandatory: true\n- Min Version: 5.6.0\n- Min Version Code: 222',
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

describe('Objective 1 — Mandatory Update Policy & Enforcement', () => {
  beforeEach(() => {
    mockMemCache.clear();
    mockMemMain.clear();
    mockActivated = true;
    mockAutoCheck = true;
    mockAutoDownload = true;
    mockChannel = 'stable';
    mockInstalledVersion = '5.5.0';
    mockInstalledCode = '221';
    mockDialogState = undefined;
    useAppUpdateStore.getState().setUpToDate(0);
    jest.clearAllMocks();
  });

  it('parses markdown lines and hidden JSON directives for policy metadata', () => {
    const markdownPolicy = parseReleasePolicyMetadata(
      '- Mandatory: true\n- Minimum Supported Version: v5.6.0\n- Minimum Version Code: 222',
    );
    expect(markdownPolicy).toEqual({
      mandatory: true,
      minVersion: '5.6.0',
      minVersionCode: 222,
    });

    const jsonCommentPolicy = parseReleasePolicyMetadata(
      'Release notes\n<!-- aak-policy: {"mandatory":true,"minVersion":"5.6.5","minVersionCode":224} -->',
    );
    expect(jsonCommentPolicy).toEqual({
      mandatory: true,
      minVersion: '5.6.5',
      minVersionCode: 224,
    });
  });

  it('enforces mandatory requirement across multi-version releases and ignores Skip', () => {
    const olderMandatory = makeRelease({
      tag_name: 'v5.6.0',
      body: 'Version Code: 222\nMin Version: 5.6.0\nMandatory: true',
    });
    const newerOptional = makeRelease({
      tag_name: 'v5.7.0',
      name: 'AAK Stream v5.7.0',
      body: 'Version Code: 225\nMandatory: false',
      assets: [
        {
          name: 'aak-stream-v5.7.0.apk',
          browser_download_url: `${AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX}v5.7.0/aak-stream-v5.7.0.apk`,
          size: 65 * 1024 * 1024,
        },
      ],
    });

    // User on 5.5.0 previously skipped both, yet 5.6.0 was mandatory -> forces straight to 5.7.0.
    const forOutdated = evaluateAvailableUpdate([olderMandatory, newerOptional], {
      installedVersion: '5.5.0',
      installedVersionCode: 221,
      beta: false,
      isTV: false,
      skippedTagName: 'v5.7.0',
    });
    expect(forOutdated?.tagName).toBe('v5.7.0');
    expect(forOutdated?.isMandatory).toBe(true);
    expect(forOutdated?.minSupportedVersion).toBe('5.6.0');

    // User on 5.6.0 (222) already satisfies 5.6.0 -> 5.7.0 is optional (and skippable).
    const forUpdated = evaluateAvailableUpdate([olderMandatory, newerOptional], {
      installedVersion: '5.6.0',
      installedVersionCode: 222,
      beta: false,
      isTV: false,
    });
    expect(forUpdated?.tagName).toBe('v5.7.0');
    expect(forUpdated?.isMandatory).toBe(false);
  });

  it('survives app restart & offline outage once mandatory policy is confirmed, and clears only when satisfied', async () => {
    const fetchMandatory = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: {get: () => 'W/"etag1"'},
      json: async () => [makeRelease()],
    });

    const outcome = await checkForAppUpdate({
      force: true,
      fetchImpl: fetchMandatory as any,
    });
    expect(outcome.status).toBe('available');
    expect(outcome.update?.isMandatory).toBe(true);
    expect(readPersistedMandatoryPolicy()?.update.tagName).toBe('v5.6.0');
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(true);

    // Simulate cold app restart while offline + user disabled autoCheck + autoDownload.
    mockAutoCheck = false;
    mockAutoDownload = false;
    useAppUpdateStore.getState().setUpToDate(0);
    // Simulate persisted storage intact on disk (re-restore what checkForAppUpdate saved):
    await checkForAppUpdate({force: true, fetchImpl: fetchMandatory as any});

    const storeSnapshotReset = useAppUpdateStore.setState;
    storeSnapshotReset({
      status: 'idle',
      availableUpdate: null,
      mandatoryPolicy: null,
      isMandatory: false,
    });

    const hydrated = hydrateUpdateEnforcementState();
    expect(hydrated?.update.tagName).toBe('v5.6.0');
    expect(useAppUpdateStore.getState().mandatoryPolicy?.update.tagName).toBe('v5.6.0');
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(true);

    // Offline GitHub API outage while locked must NOT unlock the app.
    const offlineFetch = jest.fn().mockRejectedValue(new Error('Network request failed'));
    const offlineRetry = await checkForAppUpdate({
      force: true,
      fetchImpl: offlineFetch as any,
    });
    expect(offlineRetry.status).toBe('available');
    expect(offlineRetry.fromCache).toBe(true);
    expect(offlineRetry.refreshError).toMatch(/Network request failed/);
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(true);
    expect(useAppUpdateStore.getState().mandatoryPolicy).not.toBeNull();

    // Skipping via skipUpdateVersion must remain a no-op during mandatory enforcement.
    skipUpdateVersion('v5.6.0');
    expect(readPersistedMandatoryPolicy()).not.toBeNull();

    // Dialog prompt must NOT render a dismissible modal for mandatory updates.
    promptAvailableUpdateDialog(outcome.update!);
    expect(mockShowAppDialog).not.toHaveBeenCalled();

    // Even when autoDownload=false, mandatory download runs in-app instead of just Linking.openURL.
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.downloadFile as jest.Mock).mockReturnValue({
      jobId: 99,
      promise: Promise.resolve({statusCode: 200, bytesWritten: 64 * 1024 * 1024}),
    });
    (NativeModules.ApkVerification.verifyApk as jest.Mock).mockResolvedValueOnce({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 222,
      versionName: '5.6.0',
      sha256: 'a'.repeat(64),
      signerSha256: PINNED_RELEASE_CERT_SHA256,
      isDebugBuild: false,
    });
    await downloadAndInstallUpdate(outcome.update!, {forceInAppDownload: true});
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(useAppUpdateStore.getState().status).toBe('ready_to_install');

    // Simulate process restart before pressing Install -> cached verified APK is re-verified and restored.
    useAppUpdateStore.setState({
      status: 'available',
      downloadedApkPath: null,
      verifiedMeta: null,
    });
    (NativeModules.ApkVerification.verifyApk as jest.Mock).mockResolvedValueOnce({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 222,
      versionName: '5.6.0',
      sha256: 'a'.repeat(64),
      signerSha256: PINNED_RELEASE_CERT_SHA256,
      isDebugBuild: false,
    });
    const resumedStillLocked = await recheckUpdateEnforcementOnResume();
    expect(resumedStillLocked?.update.tagName).toBe('v5.6.0');
    expect(useAppUpdateStore.getState().status).toBe('ready_to_install');

    // Simulate successful APK installation (v5.6.0, build 222) -> unlocks automatically even offline!
    mockInstalledVersion = '5.6.0';
    mockInstalledCode = '222';
    const resumedUnlocked = await recheckUpdateEnforcementOnResume();
    expect(resumedUnlocked).toBeNull();
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(false);
    expect(useAppUpdateStore.getState().mandatoryPolicy).toBeNull();
  });

  it('does not permanently lock out normal users when GitHub API is unreachable on first check', async () => {
    const downFetch = jest.fn().mockRejectedValue(new Error('503 Service Unavailable'));
    const res = await checkForAppUpdate({force: false, fetchImpl: downFetch as any});
    expect(res.status).toBe('error');
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(false);
    expect(useAppUpdateStore.getState().mandatoryPolicy).toBeNull();
  });

  it('detects mandatory hotfix build with same versionName and higher Version Code, and ignores autoCheck=false', async () => {
    const hotfixRelease = makeRelease({
      tag_name: 'v5.5.0',
      name: 'AAK Stream v5.5.0 Hotfix',
      body: 'Version Code: 222\nMandatory: true\nMin Version Code: 222',
    });
    const fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: {get: () => null},
      json: async () => [hotfixRelease],
    });

    mockAutoCheck = false;
    const outcome = await checkForAppUpdate({
      force: false,
      fetchImpl: fetchMock as any,
    });
    expect(outcome.status).toBe('available');
    expect(outcome.update?.releaseVersionCode).toBe(222);
    expect(outcome.update?.isMandatory).toBe(true);
    expect(outcome.update?.mandatoryReason).toBe('min_version_code');
    expect(hasUnmetPersistedMandatoryUpdate()).toBe(true);
  });
});
