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
const REQUEST_TIMEOUT_MS = 12_000;

const ETAG_CACHE_KEY = 'aak_update_github_etag_v1';
const RELEASES_CACHE_KEY = 'aak_update_cached_releases_v1';
const LAST_CHECK_MS_KEY = 'aak_update_last_check_ms_v1';
const SKIPPED_TAG_KEY = 'aak_update_skipped_tag_v1';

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
}

export function getLastUpdateCheckTimestamp(): number | null {
  const ts = cacheStorage.getNumber(LAST_CHECK_MS_KEY);
  return typeof ts === 'number' && ts > 0 ? ts : null;
}

export function getSkippedUpdateTag(): string | undefined {
  return mainStorage.getString(SKIPPED_TAG_KEY) || undefined;
}

export function skipUpdateVersion(tagName: string): void {
  mainStorage.setString(SKIPPED_TAG_KEY, tagName);
}

export function clearSkippedUpdateVersion(): void {
  mainStorage.delete(SKIPPED_TAG_KEY);
}

export function getInstalledAppVersion(): {
  versionName: string;
  versionCode: number;
} {
  const versionName =
    Application.nativeApplicationVersion ||
    Constants.expoConfig?.version ||
    '5.5.0';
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
    const reEvaluated = evaluateAvailableUpdate(cachedReleases, {
      installedVersion: versionName,
      installedVersionCode: versionCode,
      beta: channel === 'beta',
      isTV,
      skippedTagName: undefined,
      trustedDownloadPrefix: AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
    });
    if (!reEvaluated) {
      store.setUpToDate(getLastUpdateCheckTimestamp() ?? Date.now());
    } else {
      store.setAvailable(reEvaluated, getLastUpdateCheckTimestamp() ?? Date.now());
    }
  } else {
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

  if (!force) {
    if (!settingsStorage.isAutoCheckUpdateEnabled()) {
      return {status: 'skipped'};
    }
    const lastCheck = getLastUpdateCheckTimestamp();
    if (lastCheck && Date.now() - lastCheck < STARTUP_UPDATE_COOLDOWN_MS) {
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
        store.setUpToDate(checkedAt);
        return {status: 'up_to_date', fromCache};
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
  options?: {useDialog?: boolean},
): Promise<void> {
  const useDialog = options?.useDialog ?? true;
  if (!settingsStorage.isAutoDownloadEnabled()) {
    await Linking.openURL(update.htmlUrl);
    return;
  }

  if (!isTrustedReleaseAssetUrl(update.downloadUrl)) {
    throw new Error('Refusing untrusted update download URL.');
  }

  if (activeDownloadCancel) {
    return;
  }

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

export function promptAvailableUpdateDialog(update: AvailableAppUpdate): void {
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
