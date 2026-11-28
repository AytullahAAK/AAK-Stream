import {beforeEach, afterEach, describe, expect, it, jest} from '@jest/globals';

const mockDevSettingsReload = jest.fn();
const mockNativeRestart = jest.fn(() => Promise.resolve(true));
const mockUpdatesReloadAsync = jest.fn(() => Promise.resolve());
const mockCancelQueries = jest.fn(() => Promise.resolve());
const mockClearQueries = jest.fn();
const mockClearProviderCaches = jest.fn();
const mockSetStorageWritesFrozen = jest.fn();
const mockSuspendSync = jest.fn();
const mockResumeSync = jest.fn();
const mockDiscardDownloads = jest.fn();
const mockPrepareRestoreDownloads = jest.fn();
const mockResumeDownloads = jest.fn();

jest.mock('react-native', () => {
  const nativeModules: Record<string, any> = {
    AppRestart: {restart: (...args: any[]) => mockNativeRestart(...args)},
  };
  return {
    DevSettings: {reload: (...args: any[]) => mockDevSettingsReload(...args)},
    NativeModules: nativeModules,
  };
});

jest.mock('expo-updates', () => ({
  isEnabled: false,
  reloadAsync: () => mockUpdatesReloadAsync(),
}));

jest.mock('../src/lib/client', () => ({
  queryClient: {
    cancelQueries: () => mockCancelQueries(),
    clear: () => mockClearQueries(),
  },
}));

jest.mock('../src/lib/services/ProviderManager', () => ({
  providerManager: {
    clearAllCaches: () => mockClearProviderCaches(),
  },
}));

jest.mock('../src/lib/storage/StorageService', () => ({
  setStorageWritesFrozen: (frozen: boolean) => mockSetStorageWritesFrozen(frozen),
}));

jest.mock('../src/lib/sync/syncService', () => ({
  suspendSyncForRestart: () => mockSuspendSync(),
  resumeSyncAfterRestartFailure: () => mockResumeSync(),
}));

jest.mock('../src/lib/zustand/downloadsStore', () => ({
  discardDownloadsPersistForRestart: () => mockDiscardDownloads(),
  prepareDownloadsPersistForRestoreRestart: () => mockPrepareRestoreDownloads(),
  resumeDownloadsPersist: () => mockResumeDownloads(),
}));

import {NativeModules} from 'react-native';
import * as Updates from 'expo-updates';
import {
  restartApp,
  restartAppWithStorageTransition,
} from '../src/lib/appRestart';

describe('appRestart', () => {
  const originalDev = (globalThis as any).__DEV__;

  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as any).__DEV__ = originalDev;
    (Updates as {isEnabled: boolean}).isEnabled = false;
    (NativeModules as Record<string, any>).AppRestart = {
      restart: (...args: any[]) => mockNativeRestart(...args),
    };
  });

  afterEach(() => {
    (globalThis as any).__DEV__ = originalDev;
  });

  it('uses Expo Updates when enabled', async () => {
    (Updates as {isEnabled: boolean}).isEnabled = true;
    await restartApp('OTA update');

    expect(mockUpdatesReloadAsync).toHaveBeenCalledTimes(1);
    expect(mockDevSettingsReload).not.toHaveBeenCalled();
    expect(mockNativeRestart).not.toHaveBeenCalled();
  });

  it('preserves DevSettings.reload in dev builds', async () => {
    (globalThis as any).__DEV__ = true;
    await restartApp('Dev reload');

    expect(mockDevSettingsReload).toHaveBeenCalledWith('Dev reload');
    expect(mockNativeRestart).not.toHaveBeenCalled();
  });

  it('uses native AppRestart in standalone release builds without Expo Updates', async () => {
    (globalThis as any).__DEV__ = false;
    await restartApp('Release backup restore');

    expect(mockNativeRestart).toHaveBeenCalledWith('Release backup restore');
    expect(mockDevSettingsReload).not.toHaveBeenCalled();
  });

  it('rejects explicitly in release if native AppRestart is unavailable', async () => {
    (globalThis as any).__DEV__ = false;
    delete (NativeModules as Record<string, any>).AppRestart;

    await expect(restartApp('Error recovery')).rejects.toThrow(
      'Production app restart native module is unavailable',
    );
  });

  it('quiesces caches, discards pending downloads, commits erase, freezes writes, and restarts', async () => {
    (globalThis as any).__DEV__ = false;
    const events: string[] = [];
    mockDiscardDownloads.mockImplementation(() => events.push('discard'));
    mockSetStorageWritesFrozen.mockImplementation((frozen: boolean) =>
      events.push(`freeze:${frozen}`),
    );
    mockNativeRestart.mockImplementation(() => {
      events.push('restart');
      return Promise.resolve(true);
    });

    await restartAppWithStorageTransition({
      mode: 'erase',
      reason: 'All MMKV storage erased',
      commitStorageChange: () => {
        events.push('commit-erase');
      },
    });

    expect(mockSuspendSync).toHaveBeenCalledTimes(1);
    expect(mockClearProviderCaches).toHaveBeenCalledTimes(1);
    expect(mockCancelQueries).toHaveBeenCalledTimes(1);
    expect(mockClearQueries).toHaveBeenCalledTimes(1);
    expect(events).toEqual([
      'discard',
      'commit-erase',
      'freeze:true',
      'restart',
    ]);
  });

  it('flushes and suspends downloads after restore commit, then freezes writes and restarts', async () => {
    (globalThis as any).__DEV__ = false;
    const events: string[] = [];
    mockPrepareRestoreDownloads.mockImplementation(() =>
      events.push('prepare-restore-downloads'),
    );
    mockSetStorageWritesFrozen.mockImplementation((frozen: boolean) =>
      events.push(`freeze:${frozen}`),
    );
    mockNativeRestart.mockImplementation(() => {
      events.push('restart');
      return Promise.resolve(true);
    });

    await restartAppWithStorageTransition({
      mode: 'restore',
      reason: 'Backup restored',
      commitStorageChange: () => {
        events.push('commit-restore');
      },
    });

    expect(events).toEqual([
      'commit-restore',
      'prepare-restore-downloads',
      'freeze:true',
      'restart',
    ]);
  });

  it('unfreezes writes and resumes stores if restart throws', async () => {
    (globalThis as any).__DEV__ = false;
    mockNativeRestart.mockRejectedValueOnce(new Error('Reload failed'));

    await expect(
      restartAppWithStorageTransition({
        mode: 'erase',
        reason: 'All MMKV storage erased',
        commitStorageChange: () => {},
      }),
    ).rejects.toThrow('Reload failed');

    expect(mockSetStorageWritesFrozen).toHaveBeenLastCalledWith(false);
    expect(mockResumeDownloads).toHaveBeenCalledTimes(1);
    expect(mockResumeSync).toHaveBeenCalledTimes(1);
  });
});
