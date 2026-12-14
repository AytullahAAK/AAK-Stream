import {useEffect} from 'react';
import useMetadataOverrideStore, {
  metadataOverrideKey,
  applyMetadataOverride,
  type MetadataSourceMode,
} from '../zustand/metadataOverrideStore';
import useLocalContentStore from '../zustand/localContentStore';
import {localContentId, localContentInfo} from '../localContent/library';
import {scanEpisodes} from '../localContent/model';
import {listLocalFolder} from '../localContent/files';
import {useQuery} from '@tanstack/react-query';
import {providerManager} from '../services/ProviderManager';
import {
  cleanTitleForImdbLookup,
  resolveImdbMatchFromTitle,
  type AutoImdbMatch,
} from '../services/imdbSuggestions';
import {cacheStorage} from '../storage';
import {scheduleWhenIdle} from '../performance/idleWork';
import axios from 'axios';
import {shouldShowSynopsisSkeleton} from '../synopsisLoading';

const AUTO_IMDB_MISS_TTL_MS = 12 * 60 * 60 * 1000;

export type ActiveMetadataSource =
  | 'imdb'
  | 'imdb-manual'
  | 'provider'
  | 'provider-fallback';

const getContentInfoCacheKey = (link: string, providerValue: string) =>
  `contentInfo:${providerValue}:${link}`;

const getEnhancedMetadataCacheKey = (imdbId: string, type: string) =>
  `enhancedMeta:${type}:${imdbId}`;

const getAutoImdbMatchCacheKey = (cleanTitle: string, type: string) =>
  `imdbAutoMatch:${type}:${cleanTitle.toLowerCase()}`;

export const normalizeCinemetaType = (type?: string): 'movie' | 'series' =>
  /series|tv|show|anime/i.test(type || '') ? 'series' : 'movie';

const readCachedContentInfo = (link: string, providerValue: string) => {
  if (!link || !providerValue) return undefined;
  const cached = cacheStorage.getString(
    getContentInfoCacheKey(link, providerValue),
  );
  if (!cached) return undefined;
  try {
    const info = JSON.parse(cached);
    // Older builds could cache hero metadata here, which has no links.
    return Array.isArray(info?.linkList) ? info : undefined;
  } catch {
    return undefined;
  }
};

export const hasCachedContentInfo = (
  link: string,
  providerValue: string,
): boolean => Boolean(readCachedContentInfo(link, providerValue));

const readCachedEnhancedMetadata = (cacheKey: string, imdbId: string) => {
  const cached =
    cacheStorage.getString(cacheKey) || cacheStorage.getString(imdbId);
  if (!cached) return undefined;
  try {
    return JSON.parse(cached);
  } catch {
    return undefined;
  }
};

const readCachedAutoImdbMatch = (
  cacheKey: string,
): AutoImdbMatch | null | undefined => {
  const cached = cacheStorage.getString(cacheKey);
  if (!cached) return undefined;
  try {
    const parsed = JSON.parse(cached);
    if (parsed?.imdbId && /^tt\d+$/.test(parsed.imdbId)) {
      return parsed as AutoImdbMatch;
    }
    if (
      parsed?.miss &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < AUTO_IMDB_MISS_TTL_MS
    ) {
      return null;
    }
    return undefined;
  } catch {
    return undefined;
  }
};

// Hook for fetching content info/metadata
export const useContentInfo = (
  link: string,
  providerValue: string,
  enabled = true,
) => {
  const cacheKey = getContentInfoCacheKey(link, providerValue);
  const query = useQuery({
    queryKey: ['contentInfo', link, providerValue],
    queryFn: async ({signal}) => {
      console.log('Fetching content info for:', link);

      const data = await providerManager.getMetaData({
        link,
        provider: providerValue,
        signal,
      });
      if (!data || (!data?.title && !data?.synopsis && !data?.image)) {
        throw new Error('Error: No data returned from provider');
      }

      return data;
    },
    enabled: enabled && !!link && !!providerValue,
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000, // 1 hour
    retry: (count, error) => !error.message?.includes('WAF') && count < 1,
    initialData: () => {
      if (!enabled) return undefined;
      return readCachedContentInfo(link, providerValue);
    },
    refetchOnMount: false,
  });

  useEffect(() => {
    if (!query.data) {
      return;
    }
    return scheduleWhenIdle(() => {
      cacheStorage.setString(cacheKey, JSON.stringify(query.data));
    });
  }, [cacheKey, query.data]);

  return query;
};

// Hook for automatically resolving an IMDb match when a provider lacks imdbId
const useAutoImdbMatch = (
  rawTitle: string,
  type: string,
  enabled: boolean,
) => {
  const cleanTitle = cleanTitleForImdbLookup(rawTitle).query;
  const cinemetaType = normalizeCinemetaType(type);
  const cacheKey = getAutoImdbMatchCacheKey(cleanTitle, cinemetaType);

  const query = useQuery({
    queryKey: ['imdbAutoMatch', cinemetaType, cleanTitle],
    queryFn: async ({signal}) => {
      const match = await resolveImdbMatchFromTitle(rawTitle, type, signal);
      if (match) {
        cacheStorage.setString(cacheKey, JSON.stringify(match));
        return match;
      }
      cacheStorage.setString(
        cacheKey,
        JSON.stringify({miss: true, ts: Date.now()}),
      );
      return null;
    },
    enabled: enabled && cleanTitle.length >= 2,
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    retry: 0,
    initialData: () => {
      if (!enabled || cleanTitle.length < 2) return undefined;
      return readCachedAutoImdbMatch(cacheKey);
    },
    refetchOnMount: false,
  });

  return query;
};

// Hook for fetching enhanced metadata from Stremio (IMDb/Cinemeta)
export const useEnhancedMetadata = (
  imdbId: string,
  type: string,
  enabled = false,
) => {
  const cinemetaType = normalizeCinemetaType(type);
  const cacheKey = getEnhancedMetadataCacheKey(imdbId, cinemetaType);
  const query = useQuery({
    queryKey: ['enhancedMeta', imdbId, cinemetaType],
    queryFn: async () => {
      console.log('Fetching enhanced metadata for:', imdbId);
      try {
        if (!imdbId || !cinemetaType) {
          return null;
        }
        const response = await axios.get(
          `https://v3-cinemeta.strem.io/meta/${cinemetaType}/${imdbId}.json`,
          {timeout: 10000},
        );
        return response.data?.meta ?? null;
      } catch (error) {
        console.log('Error fetching enhanced metadata:', error);
        return readCachedEnhancedMetadata(cacheKey, imdbId) ?? null;
      }
    },
    enabled: enabled && !!imdbId && !!cinemetaType,
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000, // 2 hours
    retry: 1, // Don't retry too much for external API
    initialData: () => {
      if (!enabled) {
        return undefined;
      }
      return readCachedEnhancedMetadata(cacheKey, imdbId);
    },
    refetchOnMount: false,
  });

  useEffect(() => {
    if (!query.data || !imdbId) {
      return;
    }
    return scheduleWhenIdle(() => {
      cacheStorage.setString(cacheKey, JSON.stringify(query.data));
      cacheStorage.setString(imdbId, JSON.stringify(query.data));
    });
  }, [cacheKey, imdbId, query.data]);

  return query;
};

// Combined hook for both info and metadata
export const useContentDetails = (link: string, providerValue: string) => {
  const localId = localContentId(link);
  const localTitle = useLocalContentStore(state =>
    state.titles.find(title => title.id === localId),
  );
  // First, get the basic content info from the streaming provider.
  const {
    data: providerInfo,
    isLoading: infoLoading,
    isFetching: infoFetching,
    error: infoError,
    refetch: refetchInfo,
  } = useContentInfo(link, providerValue, !localId);

  const overrideKey = metadataOverrideKey(providerValue, link);
  const manualMetadata = useMetadataOverrideStore(
    state => state.overrides?.[overrideKey],
  );
  const sourceMode: MetadataSourceMode = useMetadataOverrideStore(
    state => state.sourceModes?.[overrideKey] ?? 'imdb',
  );

  const useProviderMetadata = !manualMetadata && sourceMode === 'provider';
  const rawProviderImdbId = providerInfo?.imdbId?.trim() || '';
  const hasExplicitImdbId = /^tt\d+$/i.test(rawProviderImdbId);

  const shouldAutoMatchImdb =
    !localId &&
    !useProviderMetadata &&
    !manualMetadata &&
    Boolean(providerInfo?.title) &&
    !hasExplicitImdbId;

  const {
    data: autoImdbMatch,
    isLoading: autoMatchLoading,
    isFetching: autoMatchFetching,
    refetch: refetchAutoMatch,
  } = useAutoImdbMatch(
    providerInfo?.title || '',
    providerInfo?.type || 'movie',
    shouldAutoMatchImdb,
  );

  const resolvedImdbId = useProviderMetadata
    ? providerInfo?.imdbId || ''
    : manualMetadata?.imdbId ||
      (hasExplicitImdbId ? rawProviderImdbId : autoImdbMatch?.imdbId || '');

  const effectiveCinemetaType =
    manualMetadata?.type ||
    autoImdbMatch?.type ||
    normalizeCinemetaType(providerInfo?.type);

  // IMDb (Cinemeta) is primary by default unless user switched to provider metadata
  // or saved an explicit metadata override.
  const shouldPopulateMeta =
    !localId &&
    !useProviderMetadata &&
    !manualMetadata &&
    Boolean(resolvedImdbId);

  const {
    data: enhancedMeta,
    isLoading: enhancedMetaLoading,
    isFetching: enhancedMetaFetching,
    refetch: refetchMeta,
  } = useEnhancedMetadata(
    resolvedImdbId,
    effectiveCinemetaType,
    shouldPopulateMeta,
  );

  const info = providerInfo
    ? manualMetadata
      ? applyMetadataOverride(providerInfo, manualMetadata)
      : !useProviderMetadata && resolvedImdbId && !providerInfo.imdbId
        ? {...providerInfo, imdbId: resolvedImdbId}
        : providerInfo
    : undefined;

  const meta = manualMetadata
    ? {
        ...manualMetadata,
        name: manualMetadata.title,
        imdbRating: manualMetadata.rating,
      }
    : shouldPopulateMeta
      ? (enhancedMeta ?? null)
      : null;

  const metaLoading =
    (shouldAutoMatchImdb && autoMatchLoading) ||
    (shouldPopulateMeta && enhancedMetaLoading);
  const metaFetching =
    (shouldAutoMatchImdb && autoMatchFetching) ||
    (shouldPopulateMeta && enhancedMetaFetching);

  const metadataSource: ActiveMetadataSource = manualMetadata
    ? 'imdb-manual'
    : useProviderMetadata
      ? 'provider'
      : enhancedMeta
        ? 'imdb'
        : 'provider-fallback';

  if (localId) {
    return {
      info: localTitle ? localContentInfo(localTitle) : undefined,
      meta: localTitle?.metadata
        ? {
            ...localTitle.metadata,
            name: localTitle.metadata.title,
            imdbRating: localTitle.metadata.rating,
          }
        : null,
      localTitle,
      metadataSource: 'imdb-manual' as ActiveMetadataSource,
      sourceMode: 'imdb' as MetadataSourceMode,
      isLoading: false,
      isMetaLoading: false,
      isRefetching: false,
      isSynopsisLoading: false,
      error: localTitle
        ? null
        : new Error('This local title is no longer imported'),
      refetch: async () => {
        if (!localTitle) return;
        const episodes = await scanEpisodes(
          localTitle.folderUri,
          listLocalFolder,
          undefined,
          !localTitle.rootFilesOnly,
        );
        // Keep edits made during the scan and never recreate a removed import.
        const latest = useLocalContentStore
          .getState()
          .titles.find(title => title.id === localId);
        if (latest) useLocalContentStore.getState().saveTitles([{...latest, episodes}]);
      },
    };
  }

  return {
    localTitle: undefined,
    info,
    meta,
    metadataSource,
    sourceMode,
    isLoading: infoLoading,
    isMetaLoading: metaLoading,
    isRefetching: infoFetching || metaFetching,
    isSynopsisLoading: shouldShowSynopsisSkeleton({
      enhancedSynopsis: meta?.description,
      providerSynopsis: info?.synopsis,
      infoLoading,
      infoFetching,
      metaLoading,
      metaFetching,
    }),
    error: infoError,
    refetch: async () => {
      await refetchInfo();
      if (shouldAutoMatchImdb) {
        await refetchAutoMatch();
      }
      if (shouldPopulateMeta && resolvedImdbId && effectiveCinemetaType) {
        await refetchMeta();
      }
    },
  };
};
