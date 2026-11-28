import {DevSettings, NativeModules} from 'react-native';
import * as Updates from 'expo-updates';
import {queryClient} from './client';
import {providerManager} from './services/ProviderManager';
import {setStorageWritesFrozen} from './storage/StorageService';
import {
  resumeSyncAfterRestartFailure,
  suspendSyncForRestart,
} from './sync/syncService';
import {
  discardDownloadsPersistForRestart,
  prepareDownloadsPersistForRestoreRestart,
  resumeDownloadsPersist,
} from './zustand/downloadsStore';

/**
 * Reloads the JS runtime across Expo Updates, dev Metro, and standalone
 * Android release builds without terminating the host process.
 */
export async function restartApp(reason = 'App restart'): Promise<void> {
  if (Updates.isEnabled) {
    await Updates.reloadAsync();
    return;
  }
  if (__DEV__) {
    DevSettings.reload(reason);
    return;
  }
  if (typeof NativeModules.AppRestart?.restart === 'function') {
    await NativeModules.AppRestart.restart(reason);
    return;
  }
  throw new Error('Production app restart native module is unavailable');
}

export interface RestartWithStorageOptions {
  mode: 'erase' | 'restore';
  reason: string;
  commitStorageChange: () => void | Promise<void>;
}

/**
 * Quiesces background writers/caches, commits storage mutation (erase or
 * restore), freezes StorageService writes against late teardown effects, and
 * restarts the React Native runtime.
 */
export async function restartAppWithStorageTransition({
  mode,
  reason,
  commitStorageChange,
}: RestartWithStorageOptions): Promise<void> {
  suspendSyncForRestart();
  providerManager.clearAllCaches();
  await queryClient.cancelQueries().catch(() => {});
  queryClient.clear();

  if (mode === 'erase') {
    discardDownloadsPersistForRestart();
  }

  try {
    await commitStorageChange();
    if (mode === 'restore') {
      prepareDownloadsPersistForRestoreRestart();
    }
    // Settle synchronous MMKV and microtask store hooks before freezing writes.
    await Promise.resolve();
    await Promise.resolve();
    setStorageWritesFrozen(true);
    await restartApp(reason);
  } catch (error) {
    setStorageWritesFrozen(false);
    resumeDownloadsPersist();
    resumeSyncAfterRestartFailure();
    throw error;
  }
}
