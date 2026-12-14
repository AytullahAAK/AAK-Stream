import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {Linking, Platform, ToastAndroid} from 'react-native';
import {cacheStorage, mainStorage, settingsStorage} from '../storage';
import {isTV} from '../tv';
import {useActivationStore} from '../activation/deviceActivation';
import {useAppUpdateStore} from '../zustand/appUpdateStore';
import useAppDialogStore, {
  showAppDialog,
  type GlobalAppDialog,
} from '../zustand/appDialogStore';
import {notificationService} from './Notification';
import {verifyUpdateApk} from './apkVerification';
import {
  isPersistedMandatoryPolicySatisfied,
  type PersistedMandatoryPolicy,
  type VerifiedCachedApkRecord,
} from './appUpdatePolicy';
import {
  AAK_GITHUB_RELEASES_API,
  AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
  compareAppVersions,
  evaluateAvailableUpdate,
  extractSha256FromText,
  isTrustedReleaseAssetUrl,
  type AppRelease,
  type AvailableAppUpdate,
} from './appUpdateReleases';

// 8-hour startup check cooldown to avoid exhausting GitHub unauthenticated API limits.
export const STARTUP_UPDATE_COOLDOWN_MS = 8 * 60 * 60 * 1000;
const LOCKED_REVALIDATION_COOLDOWN_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;

const ETAG_CACHE_KEY = 'aak_update_github_etag_v1';
const RELEASES_CACHE_KEY = 'aak_update_cached_releases_v1';
const LAST_CHECK_MS_KEY = 'aak_update_last_check_ms_v1';
const LAST_CHECK_BUILD_KEY = 'aak_update_last_check_build_v1';
const SKIPPED_TAG_KEY = 'aak_update_skipped_tag_v1';
const MANDATORY_POLICY_KEY = 'aak_update_mandatory_policy_v1';
const VERIFIED_APK_CACHE_KEY = 'aak_update_verified_apk_v1';

let inFlightCheck: Promise<CheckUpdateOutcome> | null = null;
let activeDownloadCancel: (() => void) | null = null;

export interface CheckUpdateOutcome {
  status:
    | 'skipped'
    | 'cooldown'
    | 'up_to_date'
    | 'available'
    | 'error';
  fromCache?: boolean;
  update?: AvailableAppUpdate;
  errorMessage?: string;
  refreshError?: string;
}

export function getLastUpdateCheckTimestamp(): number | null {
  const ts = cacheStorage.getNumber(LAST_CHECK_MS_KEY);
  return typeof ts === 'number' && ts > 0 ? ts : null;
}

export function getSkippedUpdateTag(): string | undefined {
  return mainStorage.getString(SKIPPED_TAG_KEY) || undefined;
}

export function skipUpdateVersion(tagName: string): void {
  const mandatory = useAppUpdateStore.getState().mandatoryPolicy;
  if (mandatory || useAppUpdateStore.getState().availableUpdate?.isMandatory) {
    return;
  }
  mainStorage.setString(SKIPPED_TAG_KEY, tagName);
}

export function clearSkippedUpdateVersion(): void {
  mainStorage.delete(SKIPPED_TAG_KEY);
}

export function readPersistedMandatoryPolicy(): PersistedMandatoryPolicy | null {
  try {
    const raw = mainStorage.getString(MANDATORY_POLICY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMandatoryPolicy;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.update ||
      typeof parsed.update.tagName !== 'string' ||
      typeof parsed.update.version !== 'string' ||
      !isTrustedReleaseAssetUrl(parsed.update.downloadUrl)
    ) {
      mainStorage.delete(MANDATORY_POLICY_KEY);
      return null;
    }
    return parsed;
  } catch {
    mainStorage.delete(MANDATORY_POLICY_KEY);
    return null;
  }
}

export function persistMandatoryPolicy(
  policy: PersistedMandatoryPolicy | null,
): void {
  if (!policy) {
    mainStorage.delete(MANDATORY_POLICY_KEY);
    return;
  }
  mainStorage.setString(MANDATORY_POLICY_KEY, JSON.stringify(policy));
}

function saveVerifiedApkRecord(record: VerifiedCachedApkRecord | null): void {
  if (!record) {
    cacheStorage.setString(VERIFIED_APK_CACHE_KEY, '');
    return;
  }
  cacheStorage.setString(VERIFIED_APK_CACHE_KEY, JSON.stringify(record));
}

function readVerifiedApkRecord(): VerifiedCachedApkRecord | null {
  try {
    const raw = cacheStorage.getString(VERIFIED_APK_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerifiedCachedApkRecord;
    if (
      !parsed ||
      typeof parsed.filePath !== 'string' ||
      !parsed.filePath ||
      typeof parsed.tagName !== 'string' ||
      typeof parsed.sha256 !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getInstalledBuildFingerprint(): string {
  const {versionName, versionCode} = getInstalledAppVersion();
  return `${versionName}:${versionCode}`;
}

/**
 * Synchronously checks any persisted mandatory update policy against the live
 * native installed build. Clears the lock immediately once satisfied (even
 * offline), or activates store enforcement before navigation mounts.
 */
export function hasUnmetPersistedMandatoryUpdate(): boolean {
  try {
    const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
    if (Platform.OS !== 'android' || isPlayStore) {
      return false;
    }
    const persisted = readPersistedMandatoryPolicy();
    if (!persisted) return false;
    return !isPersistedMandatoryPolicySatisfied(
      persisted,
      getInstalledAppVersion(),
    );
  } catch {
    return false;
  }
}

export function hydrateUpdateEnforcementState(): PersistedMandatoryPolicy | null {
  const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
  if (Platform.OS !== 'android' || isPlayStore) {
    persistMandatoryPolicy(null);
    useAppUpdateStore.getState().setMandatoryPolicy(null);
    return null;
  }

  const persisted = readPersistedMandatoryPolicy();
  const store = useAppUpdateStore.getState();
  if (!persisted) {
    if (store.mandatoryPolicy) {
      store.setMandatoryPolicy(null);
    }
    return null;
  }

  const installed = getInstalledAppVersion();
  if (isPersistedMandatoryPolicySatisfied(persisted, installed)) {
    persistMandatoryPolicy(null);
    clearSkippedUpdateVersion();
    saveVerifiedApkRecord(null);
    store.setUpToDate(getLastUpdateCheckTimestamp() ?? Date.now());
    return null;
  }

  store.setMandatoryPolicy(persisted);
  return persisted;
}

/**
 * Re-verifies a cached downloaded APK on disk (e.g., after process restart or
 * permission return) before offering one-tap installation.
 */
export async function restoreVerifiedCachedApkIfValid(
  expectedUpdate?: AvailableAppUpdate | null,
): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const target = expectedUpdate ?? useAppUpdateStore.getState().availableUpdate;
  if (!target) return false;

  const record = readVerifiedApkRecord();
  if (!record || record.tagName !== target.tagName) {
    return false;
  }

  try {
    const exists = await RNFS.exists(record.filePath);
    if (!exists) {
      saveVerifiedApkRecord(null);
      return false;
    }
    const expectedSha = target.expectedSha256 ?? record.sha256;
    const meta = await verifyUpdateApk(record.filePath, expectedSha);
    if (
      meta.versionName &&
      compareAppVersions(meta.versionName, target.version) !== 0
    ) {
      await safeDeleteFile(record.filePath);
      saveVerifiedApkRecord(null);
      return false;
    }
    if (
      target.releaseVersionCode !== undefined &&
      meta.versionCode !== target.releaseVersionCode
    ) {
      await safeDeleteFile(record.filePath);
      saveVerifiedApkRecord(null);
      return false;
    }
    useAppUpdateStore
      .getState()
      .setReadyToInstall(record.filePath, meta, expectedSha);
    return true;
  } catch {
    saveVerifiedApkRecord(null);
    return false;
  }
}

export function getInstalledAppVersion(): {
  versionName: string;
  versionCode: number;
} {
  const versionName =
    Application.nativeApplicationVersion ||
    Constants.expoConfig?.version ||
    '5.5.1';
  const rawCode = Application.nativeBuildVersion;
  const parsedCode = rawCode ? Number(rawCode) : 0;
  return {
    versionName,
    versionCode: Number.isFinite(parsedCode) ? parsedCode : 0,
  };
}

export async function fetchGithubReleasesWithEtag(options?: {
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<{releases: AppRelease[]; fromCache: boolean; checkedAt: number}> {
  const apiUrl = options?.apiUrl ?? AAK_GITHUB_RELEASES_API;
  const fetchFn = options?.fetchImpl ?? fetch;

  const cachedEtag = cacheStorage.getString(ETAG_CACHE_KEY);
  const cachedReleases = cacheStorage.getObject<AppRelease[]>(RELEASES_CACHE_KEY);

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (cachedEtag && Array.isArray(cachedReleases)) {
    headers['If-None-Match'] = cachedEtag;
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller
    ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    : undefined;

  try {
    const response = await fetchFn(apiUrl, {
      method: 'GET',
      headers,
      signal: controller?.signal,
    });

    const checkedAt = Date.now();

    if (response.status === 304 && Array.isArray(cachedReleases)) {
      cacheStorage.setNumber(LAST_CHECK_MS_KEY, checkedAt);
      return {releases: cachedReleases, fromCache: true, checkedAt};
    }

    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers?.get?.('x-ratelimit-remaining');
      if (remaining === '0' || response.status === 429) {
        throw new Error(
          'GitHub update server rate limit reached. Try again later.',
        );
      }
    }

    if (response.status === 404) {
      throw new Error('No public AAK Stream releases found yet on GitHub.');
    }

    if (!response.ok) {
      throw new Error(`GitHub Releases check failed (HTTP ${response.status}).`);
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) {
      throw new Error('Unexpected GitHub Releases response format.');
    }

    const releases = payload.filter(
      (item): item is AppRelease =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as AppRelease).tag_name === 'string',
    );

    const newEtag = response.headers?.get?.('etag');
    if (newEtag) {
      cacheStorage.setString(ETAG_CACHE_KEY, newEtag);
    }
    cacheStorage.setObject(RELEASES_CACHE_KEY, releases);
    cacheStorage.setNumber(LAST_CHECK_MS_KEY, checkedAt);

    return {releases, fromCache: false, checkedAt};
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function resolveExpectedSha256(
  update: AvailableAppUpdate,
  fetchImpl: typeof fetch = fetch,
): Promise<string | undefined> {
  if (update.expectedSha256) return update.expectedSha256;
  if (!update.checksumAssetUrl) return undefined;
  if (!isTrustedReleaseAssetUrl(update.checksumAssetUrl)) {
    throw new Error('Release checksum asset URL is not from trusted AAK-Stream releases.');
  }

  let res: Response;
  try {
    res = await fetchImpl(update.checksumAssetUrl);
  } catch {
    throw new Error('Could not download release SHA-256 checksum metadata.');
  }
  if (!res.ok) {
    throw new Error(`Failed to load release SHA-256 checksum (HTTP ${res.status}).`);
  }
  const text = await res.text();
  if (text.length > 8192) {
    throw new Error('Release checksum metadata exceeded safe size limit.');
  }
  const parsed = extractSha256FromText(text, update.assetName);
  if (!parsed) {
    throw new Error('Advertised release checksum file did not contain a valid SHA-256 hash.');
  }
  return parsed;
}

export async function handleUpdateChannelChange(
  channel: 'stable' | 'beta',
  fetchImpl?: typeof fetch,
): Promise<CheckUpdateOutcome> {
  settingsStorage.setUpdateChannel(channel);
  const store = useAppUpdateStore.getState();
  const cachedReleases = cacheStorage.getObject<AppRelease[]>(RELEASES_CACHE_KEY);

  if (Array.isArray(cachedReleases)) {
    const {versionName, versionCode} = getInstalledAppVersion();
    const checkedAt = getLastUpdateCheckTimestamp() ?? Date.now();
    const reEvaluated = evaluateAvailableUpdate(cachedReleases, {
      installedVersion: versionName,
      installedVersionCode: versionCode,
      beta: channel === 'beta',
      isTV,
      skippedTagName: undefined,
      trustedDownloadPrefix: AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
    });
    if (!reEvaluated) {
      persistMandatoryPolicy(null);
      store.setUpToDate(checkedAt);
    } else if (reEvaluated.isMandatory) {
      const policy: PersistedMandatoryPolicy = {
        update: reEvaluated,
        mandatoryReason: reEvaluated.mandatoryReason ?? 'forced_release',
        minSupportedVersion: reEvaluated.minSupportedVersion,
        minSupportedVersionCode: reEvaluated.minSupportedVersionCode,
        channel,
        recordedAt: checkedAt,
      };
      persistMandatoryPolicy(policy);
      store.setMandatoryPolicy(policy);
      store.setAvailable(reEvaluated, checkedAt);
    } else {
      persistMandatoryPolicy(null);
      store.setMandatoryPolicy(null);
      store.setAvailable(reEvaluated, checkedAt);
    }
  } else if (!readPersistedMandatoryPolicy()) {
    store.setUpToDate(Date.now());
  }

  return checkForAppUpdate({force: true, channel, fetchImpl});
}

export async function checkForAppUpdate(options?: {
  force?: boolean;
  channel?: 'stable' | 'beta';
  fetchImpl?: typeof fetch;
}): Promise<CheckUpdateOutcome> {
  const force = Boolean(options?.force);
  const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
  if (Platform.OS !== 'android' || isPlayStore) {
    return {status: 'skipped'};
  }

  if (!useActivationStore.getState().activated) {
    return {status: 'skipped'};
  }

  const persistedMandatory = hydrateUpdateEnforcementState();
  const buildFingerprint = getInstalledBuildFingerprint();
  const lastCheckBuild = cacheStorage.getString(LAST_CHECK_BUILD_KEY);
  const buildChangedSinceLastCheck =
    Boolean(lastCheckBuild) && lastCheckBuild !== buildFingerprint;
  const autoCheckEnabled = settingsStorage.isAutoCheckUpdateEnabled();

  if (!force && !buildChangedSinceLastCheck) {
    const lastCheck = getLastUpdateCheckTimestamp();
    const cooldownMs = persistedMandatory
      ? LOCKED_REVALIDATION_COOLDOWN_MS
      : STARTUP_UPDATE_COOLDOWN_MS;
    if (lastCheck && Date.now() - lastCheck < cooldownMs) {
      if (persistedMandatory) {
        await restoreVerifiedCachedApkIfValid(persistedMandatory.update);
        return {
          status: 'available',
          fromCache: true,
          update: persistedMandatory.update,
        };
      }
      return {status: 'cooldown'};
    }
  }

  if (inFlightCheck) {
    return inFlightCheck;
  }

  const run = async (): Promise<CheckUpdateOutcome> => {
    const store = useAppUpdateStore.getState();
    store.setChecking();
    try {
      const {releases, fromCache, checkedAt} = await fetchGithubReleasesWithEtag({
        fetchImpl: options?.fetchImpl,
      });
      cacheStorage.setString(LAST_CHECK_BUILD_KEY, buildFingerprint);
      const channel = options?.channel ?? settingsStorage.getUpdateChannel();
      const {versionName, versionCode} = getInstalledAppVersion();

      const update = evaluateAvailableUpdate(releases, {
        installedVersion: versionName,
        installedVersionCode: versionCode,
        beta: channel === 'beta',
        isTV,
        skippedTagName: force ? undefined : getSkippedUpdateTag(),
        trustedDownloadPrefix: AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
      });

      if (!update) {
        persistMandatoryPolicy(null);
        store.setUpToDate(checkedAt);
        return {status: 'up_to_date', fromCache};
      }

      if (update.isMandatory) {
        clearSkippedUpdateVersion();
        const policy: PersistedMandatoryPolicy = {
          update,
          mandatoryReason: update.mandatoryReason ?? 'forced_release',
          minSupportedVersion: update.minSupportedVersion,
          minSupportedVersionCode: update.minSupportedVersionCode,
          channel,
          recordedAt: checkedAt,
        };
        persistMandatoryPolicy(policy);
        // Clear any non-mandatory dialog so it cannot obscure the dedicated lock screen.
        const dialogState = useAppDialogStore.getState() as {
          dialog?: GlobalAppDialog;
          dismissDialog?: () => void;
        };
        if (dialogState?.dialog) {
          dialogState.dismissDialog?.();
        }
        store.setMandatoryPolicy(policy);
        store.setAvailable(update, checkedAt);
        await restoreVerifiedCachedApkIfValid(update);
        return {status: 'available', fromCache, update};
      }

      persistMandatoryPolicy(null);
      store.setMandatoryPolicy(null);

      if (!force && !autoCheckEnabled) {
        store.setUpToDate(checkedAt);
        return {status: 'skipped'};
      }

      if (force) {
        clearSkippedUpdateVersion();
      }
      store.setAvailable(update, checkedAt);
      return {status: 'available', fromCache, update};
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Could not check for updates right now.';
      const activeMandatory = hydrateUpdateEnforcementState();
      if (activeMandatory) {
        store.setRefreshError(msg);
        await restoreVerifiedCachedApkIfValid(activeMandatory.update);
        return {
          status: 'available',
          fromCache: true,
          update: activeMandatory.update,
          refreshError: msg,
        };
      }
      store.setError(msg);
      return {status: 'error', errorMessage: msg};
    }
  };

  inFlightCheck = run().finally(() => {
    inFlightCheck = null;
  });
  return inFlightCheck;
}

const safeDeleteFile = async (filePath: string) => {
  try {
    if (await RNFS.exists(filePath)) {
      await RNFS.unlink(filePath);
    }
  } catch {}
};

export function cancelActiveUpdateDownload(): void {
  activeDownloadCancel?.();
  activeDownloadCancel = null;
}

export async function downloadAndInstallUpdate(
  update: AvailableAppUpdate,
  options?: {useDialog?: boolean; forceInAppDownload?: boolean},
): Promise<void> {
  const isMandatory = Boolean(
    update.isMandatory || useAppUpdateStore.getState().mandatoryPolicy,
  );
  const useDialog = isMandatory ? false : (options?.useDialog ?? true);
  const forceInApp = Boolean(options?.forceInAppDownload || isMandatory);
  if (!forceInApp && !settingsStorage.isAutoDownloadEnabled()) {
    await Linking.openURL(update.htmlUrl);
    return;
  }

  if (!isTrustedReleaseAssetUrl(update.downloadUrl)) {
    throw new Error('Refusing untrusted update download URL.');
  }

  if (activeDownloadCancel) {
    return;
  }

  saveVerifiedApkRecord(null);
  const store = useAppUpdateStore.getState();
  let currentDialog: GlobalAppDialog | undefined;
  let cancelled = false;
  let expectedSize = update.sizeBytes > 0 ? update.sizeBytes : 0;
  let lastNotificationAt = 0;
  let notificationsAllowed = false;
  let progressNotifications = Promise.resolve();

  const updateId = `update-${Date.now()}`;
  const safeAssetName = update.assetName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${RNFS.CachesDirectoryPath}/${updateId}-${safeAssetName}`;

  const show = (dialog: GlobalAppDialog) => {
    if (!useDialog) return;
    if (currentDialog && useAppDialogStore.getState().dialog !== currentDialog) {
      return;
    }
    currentDialog = dialog;
    showAppDialog(dialog);
  };

  const showInstallPrompt = (
    allowed: boolean,
    expectedSha256?: string,
    error?: string,
  ) => {
    let opening = false;
    show({
      title: `Update v${update.version} Verified`,
      message:
        error ??
        (allowed
          ? 'Signature & package verified. Ready to open the Android installer.'
          : 'Allow AAK Stream to install unknown apps in Android settings, then return here to install.'),
      actions: [
        {label: 'Close'},
        {
          label: allowed ? 'Install Update' : 'Allow Permission',
          variant: 'primary',
          dismissOnPress: false,
          onPress: async () => {
            if (opening || useAppDialogStore.getState().dialog !== currentDialog) {
              return;
            }
            opening = true;
            show({
              title: 'Preparing Installer',
              message: allowed
                ? 'Opening Android package installer…'
                : 'Opening Android settings…',
              actions: [{label: 'Close'}],
            });
            try {
              const hasPermission =
                await notificationService.hasUnknownAppSourcesPermission();
              if (useAppDialogStore.getState().dialog !== currentDialog) {
                return;
              }
              if (allowed && hasPermission) {
                await notificationService.launchApkInstaller(
                  filePath,
                  expectedSha256,
                );
                showInstallPrompt(true, expectedSha256);
              } else {
                const granted =
                  hasPermission ||
                  (!allowed &&
                    (await notificationService.requestUnknownAppSourcesPermission()));
                showInstallPrompt(granted, expectedSha256);
              }
            } catch (err) {
              const msg =
                err instanceof Error
                  ? err.message
                  : allowed
                    ? 'Could not open the Android installer. Try again.'
                    : 'Could not open Android settings. Try again.';
              showInstallPrompt(allowed, expectedSha256, msg);
            }
          },
        },
      ],
    });
  };

  const reportProgress = (written: number, total: number) => {
    if (cancelled) return;
    const effectiveTotal = total > 0 ? total : expectedSize;
    store.setDownloading(written, effectiveTotal);

    const progress =
      effectiveTotal > 0 ? Math.min(written / effectiveTotal, 1) : null;
    const message =
      progress === null
        ? written > 0
          ? `${(written / 1048576).toFixed(1)} MB downloaded`
          : 'Preparing download…'
        : `${Math.floor(progress * 100)}% downloaded (${(written / 1048576).toFixed(1)} MB)`;

    show({
      title: `Downloading v${update.version}`,
      message,
      progress,
      onDismiss: () => {
        cancelled = true;
        cancelActiveUpdateDownload();
      },
      actions: [{label: 'Cancel'}],
    });

    const now = Date.now();
    if (!notificationsAllowed || now - lastNotificationAt < 1000) return;
    lastNotificationAt = now;
    progressNotifications = progressNotifications
      .then(() =>
        notificationService.displayUpdateNotification({
          id: updateId,
          title: `Downloading AAK Stream v${update.version}`,
          body: message,
          onlyAlertOnce: true,
          progress: {
            current: Math.floor((progress ?? 0) * 100),
            max: 100,
            indeterminate: progress === null,
          },
        }),
      )
      .catch(() => {});
  };

  reportProgress(0, expectedSize);
  let resolvedSha256: string | undefined;

  try {
    notificationsAllowed = await notificationService
      .ensureDownloadPermission()
      .catch(() => false);
    if (
      cancelled ||
      (useDialog && useAppDialogStore.getState().dialog !== currentDialog)
    ) {
      return;
    }

    resolvedSha256 = await resolveExpectedSha256(update);

    const {jobId, promise} = RNFS.downloadFile({
      fromUrl: update.downloadUrl,
      progressInterval: 250,
      toFile: filePath,
      begin: res => {
        if (res.contentLength > 0) {
          expectedSize = res.contentLength;
        }
        reportProgress(0, expectedSize);
      },
      progress: res => reportProgress(res.bytesWritten, res.contentLength),
    });

    activeDownloadCancel = () => {
      try {
        RNFS.stopDownload(jobId);
      } catch {}
    };

    const res = await promise;
    activeDownloadCancel = null;

    if (
      res.statusCode !== 200 ||
      res.bytesWritten <= 0 ||
      (expectedSize > 0 && res.bytesWritten !== expectedSize)
    ) {
      throw new Error(`Incomplete APK download (HTTP ${res.statusCode}).`);
    }

    if (
      cancelled ||
      (useDialog && useAppDialogStore.getState().dialog !== currentDialog)
    ) {
      await safeDeleteFile(filePath);
      store.resetDownloadState();
      return;
    }

    store.setVerifying();
    show({
      title: 'Verifying Update APK',
      message: 'Checking package ID, version, and release signature…',
      actions: [{label: 'Please wait', variant: 'default', dismissOnPress: false}],
    });

    const verifiedMeta = await verifyUpdateApk(filePath, resolvedSha256);
    if (
      verifiedMeta.versionName &&
      compareAppVersions(verifiedMeta.versionName, update.version) !== 0
    ) {
      throw new Error(
        `Update APK version mismatch (expected v${update.version}, found v${verifiedMeta.versionName}). File removed.`,
      );
    }
    if (
      update.releaseVersionCode !== undefined &&
      verifiedMeta.versionCode !== update.releaseVersionCode
    ) {
      throw new Error(
        `Update APK version code mismatch (expected ${update.releaseVersionCode}, found ${verifiedMeta.versionCode}). File removed.`,
      );
    }
    saveVerifiedApkRecord({
      filePath,
      tagName: update.tagName,
      version: update.version,
      releaseVersionCode: verifiedMeta.versionCode,
      sha256: resolvedSha256 ?? verifiedMeta.sha256,
      verifiedAt: Date.now(),
    });
    store.setReadyToInstall(filePath, verifiedMeta, resolvedSha256);
  } catch (error) {
    activeDownloadCancel = null;
    await safeDeleteFile(filePath);

    if (cancelled) {
      store.resetDownloadState();
      return;
    }

    const msg =
      error instanceof Error
        ? error.message
        : 'Update download or verification failed.';
    store.setError(msg);
    show({
      title: 'Update Failed Verification',
      message: msg,
      variant: 'error',
      actions: [
        {label: 'Close'},
        {
          label: 'Retry',
          variant: 'primary',
          dismissOnPress: false,
          onPress: () => void downloadAndInstallUpdate(update, options),
        },
      ],
    });
    return;
  } finally {
    if (notificationsAllowed && lastNotificationAt > 0) {
      void progressNotifications
        .then(() => notificationService.cancelNotification(updateId))
        .catch(() => {});
    }
  }

  if (notificationsAllowed) {
    void notificationService
      .displayUpdateNotification({
        id: 'downloadComplete',
        title: `AAK Stream v${update.version} ready`,
        body: 'Verified update ready — tap to install',
        data: {
          filePath,
          action: 'install',
          ...(resolvedSha256 ? {expectedSha256: resolvedSha256} : {}),
        },
      })
      .catch(() => {});
  }

  if (useDialog) {
    const allowed = await notificationService
      .hasUnknownAppSourcesPermission()
      .catch(() => false);
    showInstallPrompt(allowed, resolvedSha256);
  }
}

export async function installVerifiedUpdateFromStore(): Promise<
  'launched' | 'permission_required'
> {
  const {downloadedApkPath, resolvedSha256} = useAppUpdateStore.getState();
  if (!downloadedApkPath) {
    throw new Error('No verified update APK is available to install.');
  }

  const verifiedMeta = await verifyUpdateApk(downloadedApkPath, resolvedSha256);
  useAppUpdateStore
    .getState()
    .setReadyToInstall(downloadedApkPath, verifiedMeta, resolvedSha256 ?? undefined);

  let canInstall = await notificationService.hasUnknownAppSourcesPermission();
  if (!canInstall) {
    canInstall = await notificationService.requestUnknownAppSourcesPermission();
  }
  if (!canInstall) {
    return 'permission_required';
  }

  await notificationService.launchApkInstaller(
    downloadedApkPath,
    resolvedSha256,
  );
  return 'launched';
}

export async function recheckUpdateEnforcementOnResume(): Promise<
  PersistedMandatoryPolicy | null
> {
  const locked = hydrateUpdateEnforcementState();
  if (!locked) {
    return null;
  }
  await restoreVerifiedCachedApkIfValid(locked.update);
  return locked;
}

export function promptAvailableUpdateDialog(update: AvailableAppUpdate): void {
  if (update.isMandatory) {
    // Dedicated full-screen lock handles mandatory updates; do not show a dismissible dialog.
    return;
  }
  const sizeMb =
    update.sizeBytes > 0
      ? `Size: ${(update.sizeBytes / 1048576).toFixed(1)} MB`
      : 'Release APK ready';
  const channelLabel = update.prerelease ? 'Beta' : 'Stable';
  const previewNotes =
    update.changelog.length > 520
      ? `${update.changelog.slice(0, 517).trim()}...`
      : update.changelog;

  showAppDialog({
    title: `${update.title} Available`,
    message: `Version v${update.version} (${channelLabel}) · ${sizeMb}\n\n${previewNotes}`,
    actions: [
      {
        label: 'Skip Version',
        onPress: () => {
          skipUpdateVersion(update.tagName);
          useAppUpdateStore.getState().setUpToDate(Date.now());
        },
      },
      {label: 'Later'},
      {
        label: 'Update',
        variant: 'primary',
        dismissOnPress: false,
        onPress: () => {
          void downloadAndInstallUpdate(update).catch(err => {
            ToastAndroid.show(
              err instanceof Error ? err.message : 'Unable to start update',
              ToastAndroid.SHORT,
            );
          });
        },
      },
    ],
  });
}
