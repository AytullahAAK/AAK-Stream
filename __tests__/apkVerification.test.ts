const mockVerifyApk = jest.fn();
const mockCleanupStale = jest.fn();
const mockStartActivityAsync = jest.fn();
const mockGetContentUriAsync = jest.fn();
const mockHaveUnknown = jest.fn();
const mockExists = jest.fn();
const mockUnlink = jest.fn();
const mockDisplayNotification = jest.fn();

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  NativeModules: {
    ApkVerification: {
      verifyApk: (...args: any[]) => mockVerifyApk(...args),
      cleanupStaleUpdateApks: (...args: any[]) => mockCleanupStale(...args),
    },
  },
}));

jest.mock('@himanshu8443/react-native-apk-installer', () => ({
  __esModule: true,
  default: {
    packageName: 'com.aak.stream',
    haveUnknownAppSourcesPermission: (...args: any[]) => mockHaveUnknown(...args),
  },
}));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  exists: (...args: any[]) => mockExists(...args),
  unlink: (...args: any[]) => mockUnlink(...args),
  CachesDirectoryPath: '/data/user/0/com.aak.stream/cache',
}));

jest.mock('expo-intent-launcher', () => ({
  ActivityAction: {
    MANAGE_UNKNOWN_APP_SOURCES: 'android.settings.MANAGE_UNKNOWN_APP_SOURCES',
  },
  startActivityAsync: (...args: any[]) => mockStartActivityAsync(...args),
}));

jest.mock('expo-file-system/legacy', () => ({
  getContentUriAsync: (...args: any[]) => mockGetContentUriAsync(...args),
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async () => 'ch'),
    displayNotification: (...args: any[]) => mockDisplayNotification(...args),
    cancelNotification: jest.fn(async () => {}),
  },
  AndroidImportance: {HIGH: 4, DEFAULT: 3, LOW: 2},
  AndroidLaunchActivityFlag: {NEW_TASK: 1, CLEAR_TOP: 2, SINGLE_TOP: 4},
  AndroidStyle: {BIGPICTURE: 0},
  AuthorizationStatus: {AUTHORIZED: 1, PROVISIONAL: 2},
  EventType: {PRESS: 1, ACTION_PRESS: 2},
}));

jest.mock('../src/lib/storage', () => ({
  settingsStorage: {
    isNotificationsEnabled: () => true,
  },
}));

import {
  cleanupStaleUpdateApks,
  EXPECTED_AAK_PACKAGE_ID,
  normalizeSha256Hex,
  PINNED_RELEASE_CERT_SHA256,
  verifyUpdateApk,
} from '../src/lib/services/apkVerification';
import {notificationService} from '../src/lib/services/Notification';

describe('Update Phase 1 — Native APK Verification & Installer Guardrail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExists.mockResolvedValue(true);
    mockUnlink.mockResolvedValue(undefined);
    mockHaveUnknown.mockResolvedValue(true);
    mockGetContentUriAsync.mockResolvedValue('content://com.aak.stream/cache/u.apk');
    mockStartActivityAsync.mockResolvedValue({});
    mockDisplayNotification.mockResolvedValue('id');
    (notificationService as any).displayUpdateNotification = mockDisplayNotification;
  });

  it('pins the exact AAK Stream package ID and Release certificate SHA-256', () => {
    expect(EXPECTED_AAK_PACKAGE_ID).toBe('com.aak.stream');
    expect(PINNED_RELEASE_CERT_SHA256).toBe(
      '8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c',
    );
  });

  it('normalizes valid SHA-256 digests and rejects malformed values', () => {
    const formatted =
      'sha256:8A:15:16:65:53:E1:80:E4:56:38:E6:14:19:71:0A:85:5B:7C:B6:31:8D:8B:A4:28:DE:7E:F0:B7:C8:7D:7F:8C';
    expect(normalizeSha256Hex(formatted)).toBe(PINNED_RELEASE_CERT_SHA256);
    expect(() => normalizeSha256Hex('not-a-sha256')).toThrow(/Invalid expected SHA-256/);
  });

  it('rejects Release APKs whose signer differs from the pinned certificate', async () => {
    mockVerifyApk.mockResolvedValue({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 222,
      versionName: '5.6.0',
      sha256: 'a'.repeat(64),
      signerSha256: 'b'.repeat(64),
      isDebugBuild: false,
    });

    await expect(verifyUpdateApk('/cache/update-5.6.0.apk')).rejects.toThrow(
      /pinned release key/i,
    );
  });

  it('blocks launchApkInstaller when native verification rejects (wrong pkg / downgrade / cert / corrupt)', async () => {
    mockVerifyApk.mockRejectedValue(
      new Error('Update version (221) must be newer than installed version (221).'),
    );

    await expect(
      notificationService.launchApkInstaller('/cache/update-old.apk'),
    ).rejects.toThrow(/newer than installed/);
    expect(mockGetContentUriAsync).not.toHaveBeenCalled();
    expect(mockStartActivityAsync).not.toHaveBeenCalled();
  });

  it('launches Android installer only after verification passes', async () => {
    mockVerifyApk.mockResolvedValue({
      verified: true,
      packageName: 'com.aak.stream',
      versionCode: 222,
      versionName: '5.6.0',
      sha256: 'c'.repeat(64),
      signerSha256: PINNED_RELEASE_CERT_SHA256,
      isDebugBuild: false,
    });

    await notificationService.launchApkInstaller(
      '/cache/update-5.6.0.apk',
      'c'.repeat(64),
    );
    expect(mockVerifyApk).toHaveBeenCalledWith(
      '/cache/update-5.6.0.apk',
      'c'.repeat(64),
    );
    expect(mockGetContentUriAsync).toHaveBeenCalled();
    expect(mockStartActivityAsync).toHaveBeenCalledWith(
      'android.intent.action.VIEW',
      expect.objectContaining({
        data: 'content://com.aak.stream/cache/u.apk',
        type: 'application/vnd.android.package-archive',
      }),
    );
  });

  it('enforces verification on Notification tap and deletes rejected APK without retry', async () => {
    mockVerifyApk.mockRejectedValue(
      new Error('Update APK failed trusted Release Certificate verification and was removed.'),
    );

    await notificationService.actionHandler({
      type: 1,
      detail: {
        notification: {
          data: {
            action: 'install',
            filePath: '/cache/update-bad.apk',
          },
        },
      },
    } as any);

    expect(mockVerifyApk).toHaveBeenCalledWith('/cache/update-bad.apk', null);
    expect(mockHaveUnknown).not.toHaveBeenCalled();
    expect(mockStartActivityAsync).not.toHaveBeenCalled();
    expect(mockUnlink).toHaveBeenCalledWith('/cache/update-bad.apk');
    expect(mockDisplayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Update verification failed',
      }),
    );
  });

  it('delegates stale update APK cleanup safely to the native module', async () => {
    mockCleanupStale.mockResolvedValue(2);
    const count = await cleanupStaleUpdateApks();
    expect(count).toBe(2);
    expect(mockCleanupStale).toHaveBeenCalledWith(null);
  });
});
