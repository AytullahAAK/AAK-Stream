import {Image} from 'react-native';
import {cacheStorage, extensionStorage, mainStorage} from '../storage';
import {extensionManager} from '../services/ExtensionManager';
import {getHomePageData, type HomePageData} from '../getHomepagedata';
import useContentStore from '../zustand/contentStore';
import useWatchListStore from '../zustand/watchListStore';
import {queryClient} from '../client';
import {scheduleWhenIdle} from './idleWork';
import {useAdaptivePerformanceStore} from './adaptivePerformance';

const WARMUP_VERSION = 'v1';
const WARMUP_LAST_RUN_KEY = 'startup_warmup_last_ms';
const WARMUP_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_WARMED_POSTERS = 36;
const MAX_PROVIDERS_TO_WARM = 6;

const warmIconSet = new Set<string>();
let capsulePreloadPromise: Promise<void> | null = null;

/**
 * Preloads all installed provider icons into Fresco/Image memory+disk cache so
 * opening or scrolling the AAK Stream provider capsule renders bitmaps on Frame 1.
 */
export function preloadProviderCapsuleAssets(signal?: AbortSignal): Promise<void> {
  if (capsulePreloadPromise) {
    return capsulePreloadPromise;
  }
  const task = (async () => {
    if (signal?.aborted) return;
    const installed = extensionStorage.getInstalledProviders() || [];
    const activeProvider = useContentStore.getState().provider;
    const ordered = [
      ...(activeProvider?.value ? [activeProvider] : []),
      ...installed.filter(p => p.value !== activeProvider?.value),
    ];
    const uris: string[] = [];
    for (const item of ordered) {
      const clean = typeof item?.icon === 'string' ? item.icon.trim() : '';
      if (!clean.startsWith('http') || warmIconSet.has(clean)) continue;
      warmIconSet.add(clean);
      uris.push(clean);
    }
    for (let i = 0; i < uris.length; i += 4) {
      if (signal?.aborted) return;
      const batch = uris.slice(i, i + 4);
      await Promise.all(
        batch.map(uri => Image.prefetch(uri).catch(() => false)),
      );
    }
  })()
    .catch(() => {})
    .finally(() => {
      capsulePreloadPromise = null;
    });
  capsulePreloadPromise = task;
  return task;
}

const normalizeImageUris = (uris: Array<string | undefined>): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const uri of uris) {
    if (!uri || typeof uri !== 'string') continue;
    const clean = uri.trim();
    if (!clean.startsWith('http')) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= MAX_WARMED_POSTERS) break;
  }
  return result;
};

/**
 * Post-install & background startup cache warmer.
 * Pre-fetches provider manifests, top installed provider JS bundles, active Home
 * catalog rows, and poster bitmaps into the 150 MB native OkHttp/Fresco disk cache
 * so switching tabs, opening posters, and changing sources feels instant with zero lag.
 */
export function runStartupAssetWarmup(signal?: AbortSignal): Promise<void> {
  if (useAdaptivePerformanceStore.getState().policy.skipStartupWarmup) {
    return Promise.resolve();
  }
  const lastRun = mainStorage.getNumber(WARMUP_LAST_RUN_KEY) ?? 0;
  const completedVersion = mainStorage.getString('startup_warmup_version');
  const isFirstInstallRun = completedVersion !== WARMUP_VERSION;
  const now = Date.now();
  if (!isFirstInstallRun && now - lastRun < WARMUP_TTL_MS) {
    return Promise.resolve();
  }

  return (async () => {
    if (signal?.aborted) return;

    // 1. Sync & cache active provider manifest so Extensions/Source picker open instantaneously.
    await extensionManager.fetchManifest(false).catch(() => []);
    if (signal?.aborted) return;

    // 2. Warm active provider + top installed provider JS modules & icons locally.
    const installed = extensionStorage.getInstalledProviders();
    const activeProvider = useContentStore.getState().provider;
    const targets = [
      ...(activeProvider?.value ? [activeProvider] : []),
      ...installed.filter(p => p.value !== activeProvider?.value),
    ].slice(0, MAX_PROVIDERS_TO_WARM);

    const iconUrls: string[] = [];
    for (const item of installed) {
      if (item.icon) iconUrls.push(item.icon);
    }
    for (const item of targets) {
      if (signal?.aborted) return;
      const cachedModules = extensionStorage.getProviderModules(
        item.value,
        item.source?.author,
      );
      if (
        !cachedModules &&
        item.source?.url &&
        item.source?.author &&
        item.value &&
        item.version
      ) {
        await extensionManager
          .downloadProviderModules(
            item.source.url,
            item.source.author,
            item.value,
            item.version,
            item.path,
            true,
          )
          .catch(() => {});
      }
    }

    // 3. Pre-warm active Home catalog rows & hero posters into React Query + MMKV + disk image cache.
    const posterUrls: string[] = [...iconUrls];
    if (activeProvider?.value && !signal?.aborted) {
      const {providerManager} = await import('../services/ProviderManager');
      const scope = [
        activeProvider.source?.author || '',
        activeProvider.source?.url || '',
        activeProvider.value,
        activeProvider.version,
      ];
      const catalogs = await queryClient
        .fetchQuery({
          queryKey: ['homeCatalog', ...scope],
          queryFn: ({signal: qSignal}) =>
            providerManager.getCatalog({
              providerValue: activeProvider.value,
              signal: qSignal,
            }),
          staleTime: 5 * 60 * 1000,
        })
        .catch(() => []);

      if (!signal?.aborted && Array.isArray(catalogs) && catalogs.length > 0) {
        const homeData: HomePageData[] = await getHomePageData(
          activeProvider,
          signal ?? new AbortController().signal,
          {catalogs},
        ).catch(() => []);

        if (homeData.length > 0 && !signal?.aborted) {
          queryClient.setQueryData(['homePageData', ...scope], homeData);
          try {
            cacheStorage.setString(
              'homeData:' + JSON.stringify(scope),
              JSON.stringify(homeData),
            );
          } catch {}
          for (const row of homeData) {
            for (const post of row.Posts ?? []) {
              if (post?.image) posterUrls.push(post.image);
            }
          }
        }
      }
    }

    // 4. Include Library watchlist posters so Library tab opens with decoded disk artwork.
    const watchList = useWatchListStore.getState().watchList ?? [];
    for (const item of watchList.slice(0, 16)) {
      if (item?.poster) posterUrls.push(item.poster);
    }

    // 5. Prefetch posters gently in small batches into OkHttp/Fresco 150 MB disk cache.
    const uniquePosters = normalizeImageUris(posterUrls);
    for (let i = 0; i < uniquePosters.length; i += 2) {
      if (signal?.aborted) return;
      const batch = uniquePosters.slice(i, i + 2);
      await Promise.all(
        batch.map(uri => Image.prefetch(uri).catch(() => false)),
      );
    }

    if (!signal?.aborted) {
      mainStorage.setString('startup_warmup_version', WARMUP_VERSION);
      mainStorage.setNumber(WARMUP_LAST_RUN_KEY, Date.now());
    }
  })().catch(() => {});
}

/** Schedules non-blocking startup asset/catalog warmup once initial UI interactions settle. */
export function scheduleStartupWarmup(): () => void {
  return scheduleWhenIdle(signal => runStartupAssetWarmup(signal), 2200, false);
}
