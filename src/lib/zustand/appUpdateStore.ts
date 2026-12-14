import {create} from 'zustand';
import type {AvailableAppUpdate} from '../services/appUpdateReleases';
import type {VerifiedApkMetadata} from '../services/apkVerification';
import type {PersistedMandatoryPolicy} from '../services/appUpdatePolicy';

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
  mandatoryPolicy: PersistedMandatoryPolicy | null;
  isMandatory: boolean;
  progress: number | null;
  downloadedBytes: number;
  totalBytes: number;
  downloadedApkPath: string | null;
  verifiedMeta: VerifiedApkMetadata | null;
  resolvedSha256: string | null;
  sha256MatchedRelease: boolean;
  lastCheckedAt: number | null;
  errorMessage: string | null;
  refreshError: string | null;
  setChecking: () => void;
  setUpToDate: (checkedAt: number) => void;
  setAvailable: (update: AvailableAppUpdate, checkedAt: number) => void;
  setMandatoryPolicy: (policy: PersistedMandatoryPolicy | null) => void;
  setRefreshError: (message: string | null) => void;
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
  mandatoryPolicy: null,
  isMandatory: false,
  progress: null,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedApkPath: null,
  verifiedMeta: null,
  resolvedSha256: null,
  sha256MatchedRelease: false,
  lastCheckedAt: null,
  errorMessage: null,
  refreshError: null,

  setChecking: () =>
    set(state => ({
      status:
        state.status === 'downloading' ||
        state.status === 'verifying' ||
        state.status === 'ready_to_install'
          ? state.status
          : 'checking',
      errorMessage: null,
      refreshError: null,
    })),

  setUpToDate: checkedAt =>
    set({
      status: 'up_to_date',
      availableUpdate: null,
      mandatoryPolicy: null,
      isMandatory: false,
      downloadedApkPath: null,
      verifiedMeta: null,
      resolvedSha256: null,
      sha256MatchedRelease: false,
      progress: null,
      downloadedBytes: 0,
      totalBytes: 0,
      lastCheckedAt: checkedAt,
      errorMessage: null,
      refreshError: null,
    }),

  setAvailable: (update, checkedAt) =>
    set(state => {
      const sameTag = state.availableUpdate?.tagName === update.tagName;
      const keepReady =
        sameTag &&
        Boolean(state.downloadedApkPath && state.verifiedMeta) &&
        state.status !== 'downloading' &&
        state.status !== 'verifying';
      return {
        status: keepReady ? 'ready_to_install' : 'available',
        availableUpdate: update,
        isMandatory: Boolean(update.isMandatory || state.mandatoryPolicy),
        lastCheckedAt: checkedAt,
        errorMessage: null,
        refreshError: null,
      };
    }),

  setMandatoryPolicy: policy =>
    set(state => ({
      mandatoryPolicy: policy,
      isMandatory: Boolean(policy || state.availableUpdate?.isMandatory),
      availableUpdate: policy
        ? state.availableUpdate &&
          state.availableUpdate.tagName === policy.update.tagName
          ? {...state.availableUpdate, ...policy.update}
          : policy.update
        : state.availableUpdate,
      status:
        policy &&
        (state.status === 'idle' ||
          state.status === 'up_to_date' ||
          state.status === 'checking')
          ? 'available'
          : state.status,
    })),

  setRefreshError: message =>
    set(state => ({
      refreshError: message,
      status:
        state.status === 'checking'
          ? state.downloadedApkPath && state.verifiedMeta
            ? 'ready_to_install'
            : state.availableUpdate || state.mandatoryPolicy
              ? 'available'
              : 'error'
          : state.status,
    })),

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
      status: state.availableUpdate || state.mandatoryPolicy ? 'available' : 'idle',
      isMandatory: Boolean(state.mandatoryPolicy || state.availableUpdate?.isMandatory),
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
