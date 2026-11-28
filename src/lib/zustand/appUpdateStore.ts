import {create} from 'zustand';
import type {AvailableAppUpdate} from '../services/appUpdateReleases';
import type {VerifiedApkMetadata} from '../services/apkVerification';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'ready_to_install'
  | 'error';

export interface AppUpdateStoreState {
  status: AppUpdateStatus;
  availableUpdate: AvailableAppUpdate | null;
  progress: number | null;
  downloadedBytes: number;
  totalBytes: number;
  downloadedApkPath: string | null;
  verifiedMeta: VerifiedApkMetadata | null;
  resolvedSha256: string | null;
  sha256MatchedRelease: boolean;
  lastCheckedAt: number | null;
  errorMessage: string | null;
  setChecking: () => void;
  setUpToDate: (checkedAt: number) => void;
  setAvailable: (update: AvailableAppUpdate, checkedAt: number) => void;
  setDownloading: (written: number, total: number) => void;
  setVerifying: () => void;
  setReadyToInstall: (
    apkPath: string,
    meta: VerifiedApkMetadata,
    expectedReleaseSha256?: string,
  ) => void;
  setError: (message: string) => void;
  resetDownloadState: () => void;
}

export const useAppUpdateStore = create<AppUpdateStoreState>(set => ({
  status: 'idle',
  availableUpdate: null,
  progress: null,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedApkPath: null,
  verifiedMeta: null,
  resolvedSha256: null,
  sha256MatchedRelease: false,
  lastCheckedAt: null,
  errorMessage: null,

  setChecking: () =>
    set({
      status: 'checking',
      errorMessage: null,
    }),

  setUpToDate: checkedAt =>
    set({
      status: 'up_to_date',
      availableUpdate: null,
      downloadedApkPath: null,
      verifiedMeta: null,
      resolvedSha256: null,
      sha256MatchedRelease: false,
      progress: null,
      downloadedBytes: 0,
      totalBytes: 0,
      lastCheckedAt: checkedAt,
      errorMessage: null,
    }),

  setAvailable: (update, checkedAt) =>
    set(state => {
      const sameTag = state.availableUpdate?.tagName === update.tagName;
      return {
        status:
          sameTag && state.status === 'ready_to_install'
            ? 'ready_to_install'
            : 'available',
        availableUpdate: update,
        lastCheckedAt: checkedAt,
        errorMessage: null,
      };
    }),

  setDownloading: (written, total) =>
    set({
      status: 'downloading',
      downloadedBytes: written,
      totalBytes: total,
      progress: total > 0 ? Math.min(written / total, 1) : null,
      errorMessage: null,
    }),

  setVerifying: () =>
    set({
      status: 'verifying',
      progress: 1,
      errorMessage: null,
    }),

  setReadyToInstall: (apkPath, meta, expectedReleaseSha256) =>
    set({
      status: 'ready_to_install',
      downloadedApkPath: apkPath,
      verifiedMeta: meta,
      resolvedSha256: expectedReleaseSha256 ?? null,
      sha256MatchedRelease: Boolean(
        expectedReleaseSha256 &&
          meta.sha256.toLowerCase() === expectedReleaseSha256.toLowerCase(),
      ),
      progress: 1,
      errorMessage: null,
    }),

  setError: message =>
    set({
      status: 'error',
      downloadedApkPath: null,
      verifiedMeta: null,
      resolvedSha256: null,
      sha256MatchedRelease: false,
      progress: null,
      errorMessage: message,
    }),

  resetDownloadState: () =>
    set(state => ({
      status: state.availableUpdate ? 'available' : 'idle',
      downloadedApkPath: null,
      verifiedMeta: null,
      resolvedSha256: null,
      sha256MatchedRelease: false,
      progress: null,
      downloadedBytes: 0,
      totalBytes: 0,
      errorMessage: null,
    })),
}));
