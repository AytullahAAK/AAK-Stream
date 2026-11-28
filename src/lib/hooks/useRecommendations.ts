import axios from 'axios';
import Constants from 'expo-constants';
import {useQuery} from '@tanstack/react-query';
import {settingsStorage} from '../storage';
import {getProxyApiUrl, getTmdbApiKey} from './useTmdbStory';

export interface RecommendedTitleItem {
  id: string;
  imdbId?: string;
  tmdbId?: number;
  title: string;
  poster?: string;
  year?: string;
  rating?: number;
  mediaType: 'movie' | 'tv';
  genres: string[];
  matchReason?: string;
  score: number;
}

export interface RecommendationSeedInput {
  enabled?: boolean;
  title?: string;
  imdbId?: string;
  tmdbId?: number | string;
  mediaType?: string;
  genres?: string[];
  cast?: string[];
  directors?: string[];
  year?: string;
}

const TMDB_API_URL = 'https://api.themoviedb.org/3';

export function normalizeTitleKey(value?: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeRecommendationMediaType(type?: string): 'movie' | 'tv' {
  return /series|tv|show|mini|anime/i.test(type || '') ? 'tv' : 'movie';
}

function parseYearNumber(raw?: string): number | undefined {
  const match = String(raw || '').match(/\d{4}/);
  if (!match) return undefined;
  const yr = parseInt(match[0], 10);
  return Number.isFinite(yr) ? yr : undefined;
}

function toSetLower(values?: string[]): Set<string> {
  return new Set(
    (values ?? [])
      .map(v => String(v || '').trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Multi-signal relevance scorer so recommendations strictly reflect genre,
 * cast, director, and era overlap without falling back to generic Trending.
 */
export function scoreRecommendationCandidate(
  candidate: {
    id: string;
    imdbId?: string;
    title: string;
    genres?: string[];
    cast?: string[];
    director?: string[];
    year?: string;
    rating?: number;
  },
  seed: {
    titleKey: string;
    imdbId?: string;
    genres: Set<string>;
    cast: Set<string>;
    directors: Set<string>;
    year?: number;
  },
  baseScore = 0,
): {score: number; matchReason?: string} | null {
  const candidateTitleKey = normalizeTitleKey(candidate.title);
  if (!candidateTitleKey) return null;
  if (seed.titleKey && candidateTitleKey === seed.titleKey) return null;
  if (seed.imdbId && candidate.imdbId && candidate.imdbId === seed.imdbId) {
    return null;
  }

  let score = baseScore;
  const reasons: string[] = [];

  const matchedGenres: string[] = [];
  (candidate.genres ?? []).forEach(g => {
    const norm = String(g || '').trim();
    if (norm && seed.genres.has(norm.toLowerCase())) {
      matchedGenres.push(norm);
    }
  });
  if (matchedGenres.length > 0) {
    score += matchedGenres.length * 26 + (matchedGenres.length >= 2 ? 14 : 0);
    reasons.push(matchedGenres.slice(0, 2).join(' · '));
  }

  let castHits = 0;
  (candidate.cast ?? []).forEach(person => {
    if (seed.cast.has(String(person || '').trim().toLowerCase())) {
      castHits += 1;
    }
  });
  if (castHits > 0) {
    score += castHits * 30;
    reasons.push(castHits === 1 ? 'Shared cast' : `${castHits} shared cast`);
  }

  let dirHits = 0;
  (candidate.director ?? []).forEach(person => {
    if (seed.directors.has(String(person || '').trim().toLowerCase())) {
      dirHits += 1;
    }
  });
  if (dirHits > 0) {
    score += dirHits * 38;
    reasons.push('Same director');
  }

  const candYear = parseYearNumber(candidate.year);
  if (seed.year && candYear) {
    const diff = Math.abs(seed.year - candYear);
    if (diff <= 12) {
      score += Math.max(1, Math.round(8 - diff * 0.5));
    }
  }

  if (baseScore === 0 && score < 26) {
    return null;
  }

  if (candidate.rating && candidate.rating > 0) {
    score += Math.max(0, candidate.rating - 5.5) * 2.2;
  }

  return {
    score,
    matchReason: reasons[0],
  };
}

async function fetchTmdbRecommendations({
  apiKey,
  imdbId,
  tmdbId,
  mediaType,
  signal,
}: {
  apiKey: string;
  imdbId?: string;
  tmdbId?: number | string;
  mediaType: 'movie' | 'tv';
  signal?: AbortSignal;
}): Promise<RecommendedTitleItem[]> {
  let resolvedId = Number(tmdbId);
  let resolvedType: 'movie' | 'tv' = mediaType;

  if (!Number.isFinite(resolvedId) || resolvedId <= 0) {
    if (!imdbId) return [];
    const findRes = await axios.get(`${TMDB_API_URL}/find/${imdbId}`, {
      params: {
        api_key: apiKey,
        external_source: 'imdb_id',
        language: 'en-US',
      },
      signal,
      timeout: 9000,
    });
    const tvMatch = findRes.data?.tv_results?.[0];
    const movieMatch = findRes.data?.movie_results?.[0];
    const picked =
      mediaType === 'tv' ? tvMatch || movieMatch : movieMatch || tvMatch;
    if (!picked?.id) return [];
    resolvedId = picked.id;
    resolvedType = picked === tvMatch ? 'tv' : 'movie';
  }

  const [recsRes, similarRes] = await Promise.allSettled([
    axios.get(`${TMDB_API_URL}/${resolvedType}/${resolvedId}/recommendations`, {
      params: {api_key: apiKey, language: 'en-US', page: 1},
      signal,
      timeout: 9000,
    }),
    axios.get(`${TMDB_API_URL}/${resolvedType}/${resolvedId}/similar`, {
      params: {api_key: apiKey, language: 'en-US', page: 1},
      signal,
      timeout: 9000,
    }),
  ]);

  const byId = new Map<number, RecommendedTitleItem>();
  const ingest = (
    list: any[],
    baseWeight: number,
    defaultReason: string,
  ) => {
    list.forEach((entry: any, idx: number) => {
      if (!entry?.id) return;
      const itemTitle = String(entry.title || entry.name || '').trim();
      if (!itemTitle) return;
      const existing = byId.get(entry.id);
      const score = Math.max(10, baseWeight - idx * 1.5);
      const poster = entry.poster_path
        ? `https://image.tmdb.org/t/p/w500${entry.poster_path}`
        : undefined;
      const release = String(
        entry.release_date || entry.first_air_date || '',
      );
      if (existing) {
        existing.score = Math.max(existing.score, score) + 12;
        return;
      }
      byId.set(entry.id, {
        id: `tmdb-${entry.id}`,
        tmdbId: entry.id,
        title: itemTitle,
        poster,
        year: release ? release.slice(0, 4) : undefined,
        rating:
          typeof entry.vote_average === 'number' && entry.vote_average > 0
            ? Math.round(entry.vote_average * 10) / 10
            : undefined,
        mediaType: resolvedType,
        genres: [],
        matchReason: defaultReason,
        score,
      });
    });
  };

  if (recsRes.status === 'fulfilled') {
    ingest(recsRes.value.data?.results ?? [], 100, 'Recommended pick');
  }
  if (similarRes.status === 'fulfilled') {
    ingest(similarRes.value.data?.results ?? [], 72, 'Similar themes');
  }

  return Array.from(byId.values());
}

async function fetchCinemetaGenreRecommendations({
  mediaType,
  seed,
  rawGenres,
  signal,
}: {
  mediaType: 'movie' | 'tv';
  seed: {
    titleKey: string;
    imdbId?: string;
    genres: Set<string>;
    cast: Set<string>;
    directors: Set<string>;
    year?: number;
  };
  rawGenres: string[];
  signal?: AbortSignal;
}): Promise<RecommendedTitleItem[]> {
  const cinemetaType = mediaType === 'tv' ? 'series' : 'movie';
  const queryGenres = rawGenres
    .map(g => g.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (queryGenres.length === 0) return [];

  const responses = await Promise.allSettled(
    queryGenres.map(genre =>
      axios.get(
        `https://v3-cinemeta.strem.io/catalog/${cinemetaType}/top/genre=${encodeURIComponent(genre)}.json`,
        {signal, timeout: 9000},
      ),
    ),
  );

  const byKey = new Map<string, RecommendedTitleItem>();
  responses.forEach(res => {
    if (res.status !== 'fulfilled') return;
    const metas: any[] = Array.isArray(res.value.data?.metas)
      ? res.value.data.metas
      : [];
    metas.forEach((meta: any) => {
      const imdb = String(meta?.imdb_id || meta?.id || '').trim();
      const title = String(meta?.name || '').trim();
      if (!title) return;
      const key = imdb.startsWith('tt') ? imdb : normalizeTitleKey(title);
      const ratingNum = meta?.imdbRating
        ? parseFloat(String(meta.imdbRating))
        : NaN;
      const scored = scoreRecommendationCandidate(
        {
          id: key,
          imdbId: imdb.startsWith('tt') ? imdb : undefined,
          title,
          genres: Array.isArray(meta?.genres) ? meta.genres : [],
          cast: Array.isArray(meta?.cast) ? meta.cast : [],
          director: Array.isArray(meta?.director) ? meta.director : [],
          year: meta?.releaseInfo ? String(meta.releaseInfo) : undefined,
          rating: Number.isFinite(ratingNum) ? ratingNum : undefined,
        },
        seed,
      );
      if (!scored) return;

      const existing = byKey.get(key);
      if (!existing || scored.score > existing.score) {
        byKey.set(key, {
          id: key,
          imdbId: imdb.startsWith('tt') ? imdb : undefined,
          title,
          poster: typeof meta?.poster === 'string' ? meta.poster : undefined,
          year: meta?.releaseInfo ? String(meta.releaseInfo).slice(0, 9) : undefined,
          rating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : undefined,
          mediaType,
          genres: Array.isArray(meta?.genres) ? meta.genres : [],
          matchReason: scored.matchReason,
          score: scored.score,
        });
      }
    });
  });

  return Array.from(byKey.values());
}

export async function fetchTitleRecommendations(
  input: RecommendationSeedInput & {signal?: AbortSignal},
): Promise<RecommendedTitleItem[]> {
  const mediaType = normalizeRecommendationMediaType(input.mediaType);
  const titleKey = normalizeTitleKey(input.title);
  const rawGenres = (input.genres ?? []).filter(Boolean);
  const seed = {
    titleKey,
    imdbId: input.imdbId?.trim() || undefined,
    genres: toSetLower(rawGenres),
    cast: toSetLower(input.cast),
    directors: toSetLower(input.directors),
    year: parseYearNumber(input.year),
  };

  const tmdbKey =
    getTmdbApiKey() ||
    String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();
  const proxyUrl = getProxyApiUrl();

  const tasks: Array<Promise<RecommendedTitleItem[]>> = [];

  if (tmdbKey && (input.tmdbId || seed.imdbId)) {
    tasks.push(
      fetchTmdbRecommendations({
        apiKey: tmdbKey,
        imdbId: seed.imdbId,
        tmdbId: input.tmdbId,
        mediaType,
        signal: input.signal,
      }).catch(() => []),
    );
  }

  if (proxyUrl && seed.imdbId) {
    tasks.push(
      axios
        .get(proxyUrl, {
          params: {url: seed.imdbId},
          signal: input.signal,
          timeout: 12000,
        })
        .then(res => {
          const list = res.data?.raw?.mainColumnData?.moreLikeThisTitles;
          if (!Array.isArray(list)) return [];
          return list
            .map((t: any, idx: number): RecommendedTitleItem | null => {
              const title = String(t.titleText || t.originalTitleText || '').trim();
              if (!title || normalizeTitleKey(title) === titleKey) return null;
              const rawRating = t.ratingsSummary?.aggregateRating;
              const parsed =
                typeof rawRating === 'number'
                  ? rawRating
                  : rawRating
                    ? parseFloat(String(rawRating))
                    : NaN;
              return {
                id: String(t.id || `proxy-${idx}`),
                imdbId: typeof t.id === 'string' && t.id.startsWith('tt') ? t.id : undefined,
                title,
                poster: t.primaryImage?.url || undefined,
                rating: Number.isFinite(parsed) && parsed > 0 ? parsed : undefined,
                mediaType: t.titleType?.id === 'tvSeries' ? 'tv' : 'movie',
                genres: [],
                matchReason: 'More like this',
                score: 94 - idx * 1.5,
              };
            })
            .filter((x): x is RecommendedTitleItem => x !== null);
        })
        .catch(() => []),
    );
  }

  if (rawGenres.length > 0) {
    tasks.push(
      fetchCinemetaGenreRecommendations({
        mediaType,
        seed,
        rawGenres,
        signal: input.signal,
      }).catch(() => []),
    );
  }

  if (tasks.length === 0) return [];

  const results = await Promise.all(tasks);
  const merged = new Map<string, RecommendedTitleItem>();
  results.flat().forEach(item => {
    const titleNorm = normalizeTitleKey(item.title);
    if (!titleNorm || titleNorm === titleKey) return;
    if (seed.imdbId && item.imdbId && item.imdbId === seed.imdbId) return;
    const dedupeKey = item.imdbId || titleNorm;
    const existing = merged.get(dedupeKey);
    if (!existing) {
      merged.set(dedupeKey, item);
      return;
    }
    merged.set(dedupeKey, {
      ...existing,
      poster: existing.poster || item.poster,
      imdbId: existing.imdbId || item.imdbId,
      rating: existing.rating ?? item.rating,
      year: existing.year || item.year,
      genres: existing.genres.length > 0 ? existing.genres : item.genres,
      matchReason: existing.matchReason || item.matchReason,
      score: Math.max(existing.score, item.score) + 15,
    });
  });

  return Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}

export function useRecommendations(input: RecommendationSeedInput) {
  const apiKeyRevision = settingsStorage.getTmdbApiKeyRevision();
  const genresKey = (input.genres ?? []).slice(0, 4).join('|');
  const castKey = (input.cast ?? []).slice(0, 4).join('|');

  return useQuery({
    queryKey: [
      'titleRecommendations',
      input.imdbId || '',
      input.tmdbId || '',
      input.title || '',
      input.mediaType || '',
      genresKey,
      castKey,
      apiKeyRevision,
    ],
    queryFn: ({signal}) => fetchTitleRecommendations({...input, signal}),
    enabled: Boolean(
      (input.enabled ?? true) &&
        (input.imdbId || input.tmdbId || (input.genres && input.genres.length > 0)),
    ),
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 12 * 60 * 60 * 1000,
    retry: 1,
  });
}
