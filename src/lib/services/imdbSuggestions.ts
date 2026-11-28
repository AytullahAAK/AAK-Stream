import axios from 'axios';

export interface IMDbSuggestion {
  imdbId?: string;
  poster?: string;
  title: string;
  type: 'movie' | 'tv';
  year?: number;
}

export interface AutoImdbMatch {
  imdbId: string;
  type: 'movie' | 'series';
  title: string;
  year?: number;
}

const RELEASE_NOISE_PATTERNS: RegExp[] = [
  /\[[^\]]*\]/g,
  /\((?:dual\s*audio|multi\s*(?:audio|sub|lang)|hindi(?:\s*dub(?:bed)?)?|eng(?:lish)?(?:\s*dub(?:bed)?)?|esub|msub|subbed|dubbed|unrated|extended|director'?s?\s*cut|\d{3,4}p|4k|uhd|hdr\d*|web[\s.-]?dl|webrip|bluray|bdrip|hevc|x264|x265|avc)[^)]*\)/gi,
  /\b(?:s\d{1,3}\s*[-–to]+\s*s?\d{1,3}|seasons?\s*\d{1,3}(?:\s*[-–to]+\s*\d{1,3})?|s\d{1,3}(?:\s*e\d{1,3})?)\b/gi,
  /\b(?:4k|2160p|1440p|1080p|720p|540p|480p|360p|uhd|fhd|hdrip|hdcam|camrip|web[\s.-]?dl|webrip|bluray|bdrip|remux|hevc|h\.?265|x265|h\.?264|x264|10[\s.-]?bit|dolby\s*vision|dovi|hdr10\+?|hdr10|hdr|sdr|dual[\s._-]*audio|multi[\s._-]*(?:audio|sub(?:s|titles?)?)|hindi[\s._-]*dub(?:bed)?|eng(?:lish)?[\s._-]*dub(?:bed)?|esub(?:s)?|msub|subbed|dubbed)\b/gi,
];

const normalizeComparableTitle = (value: string): string =>
  value
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const cleanTitleForImdbLookup = (
  rawTitle: string,
): {query: string; year?: number} => {
  if (!rawTitle) {
    return {query: ''};
  }

  const parenYearMatch = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
  let year = parenYearMatch ? Number(parenYearMatch[1]) : undefined;
  let cleaned = rawTitle.replace(/\((19\d{2}|20\d{2})\)/g, ' ');

  for (const pattern of RELEASE_NOISE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  cleaned = cleaned
    .replace(/[•|]+/g, ' ')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!year) {
    // Only extract a trailing release year when preceded by non-empty title words
    // that are not part of a known year-titled work like "Blade Runner 2099".
    const trailingYear = cleaned.match(/^(.+?)\s+(19\d{2}|20[0-2]\d)$/);
    if (trailingYear && trailingYear[1].trim().length >= 3) {
      const candidateYear = Number(trailingYear[2]);
      const currentYear = new Date().getFullYear() + 1;
      if (candidateYear <= currentYear) {
        year = candidateYear;
        cleaned = trailingYear[1].trim();
      }
    }
  }

  return {query: cleaned.trim(), year};
};

export const fetchIMDbSuggestions = async (
  query: string,
  signal?: AbortSignal,
): Promise<IMDbSuggestion[]> => {
  const clean = query.trim().toLowerCase();
  if (clean.length < 2) {
    return [];
  }

  const firstChar = /^[a-z0-9]/.test(clean) ? clean.charAt(0) : 'x';
  const url = `https://v3.sg.media-imdb.com/suggestion/titles/${encodeURIComponent(
    firstChar,
  )}/${encodeURIComponent(clean)}.json`;

  try {
    const response = await axios.get<{
      d?: Array<{
        id?: string;
        i?: {imageUrl?: string};
        l?: string;
        q?: string;
        qid?: string;
        y?: number;
      }>;
    }>(url, {
      signal,
      timeout: 5000,
    });

    const items = response.data?.d;
    if (!Array.isArray(items)) {
      return [];
    }

    const suggestions: IMDbSuggestion[] = [];
    const seenTitles = new Set<string>();

    for (const item of items) {
      const title = item?.l?.trim();
      if (!title) continue;

      const normalizedTitle = item.id || title.toLowerCase();
      if (seenTitles.has(normalizedTitle)) continue;
      seenTitles.add(normalizedTitle);

      const q = String(item?.q || '').toLowerCase();
      const qid = String(item?.qid || '').toLowerCase();
      const isTv =
        qid.startsWith('tv') ||
        qid.includes('series') ||
        q.includes('tv') ||
        q.includes('series') ||
        q.includes('episode');

      suggestions.push({
        imdbId: /^tt\d+$/.test(item.id || '') ? item.id : undefined,
        poster:
          typeof item.i?.imageUrl === 'string' ? item.i.imageUrl : undefined,
        title,
        type: isTv ? 'tv' : 'movie',
        year: item?.y,
      });
    }

    return suggestions;
  } catch (error) {
    if (axios.isCancel(error)) {
      return [];
    }
    console.warn('Error fetching IMDb suggestions:', error);
    return [];
  }
};

export const pickBestImdbSuggestion = (
  suggestions: IMDbSuggestion[],
  query: string,
  mediaType: string,
  yearHint?: number,
): AutoImdbMatch | null => {
  const normalizedQuery = normalizeComparableTitle(query);
  if (!normalizedQuery) return null;

  const isSeriesQuery = /series|tv|show|anime/i.test(mediaType);
  const desiredType: 'movie' | 'tv' = isSeriesQuery ? 'tv' : 'movie';
  const queryWords = normalizedQuery.split(' ').filter(Boolean);

  let best: {suggestion: IMDbSuggestion; score: number} | undefined;

  for (let i = 0; i < suggestions.length; i++) {
    const item = suggestions[i];
    if (!item.imdbId || !/^tt\d+$/.test(item.imdbId)) continue;

    const normalizedCandidate = normalizeComparableTitle(item.title);
    if (!normalizedCandidate) continue;

    let titleScore = 0;
    if (normalizedCandidate === normalizedQuery) {
      titleScore = 100;
    } else if (
      normalizedCandidate.startsWith(`${normalizedQuery} `) ||
      normalizedQuery.startsWith(`${normalizedCandidate} `)
    ) {
      titleScore = 65;
    } else {
      const candidateWords = normalizedCandidate.split(' ').filter(Boolean);
      const overlap = queryWords.filter(w => candidateWords.includes(w)).length;
      const ratio =
        overlap / Math.max(queryWords.length, candidateWords.length, 1);
      if (ratio >= 0.6) {
        titleScore = Math.round(ratio * 60);
      }
    }

    if (titleScore === 0) continue;

    let score = titleScore - i * 0.5;
    score += item.type === desiredType ? 35 : -10;

    if (yearHint && item.year) {
      const diff = Math.abs(item.year - yearHint);
      if (diff === 0) score += 25;
      else if (diff === 1) score += 12;
      else if (diff > 5) score -= 10;
    }

    if (!best || score > best.score) {
      best = {suggestion: item, score};
    }
  }

  if (!best?.suggestion.imdbId) {
    return null;
  }

  return {
    imdbId: best.suggestion.imdbId,
    type: best.suggestion.type === 'tv' ? 'series' : 'movie',
    title: best.suggestion.title,
    year: best.suggestion.year,
  };
};

export const resolveImdbMatchFromTitle = async (
  rawTitle: string,
  mediaType: string,
  signal?: AbortSignal,
): Promise<AutoImdbMatch | null> => {
  const {query, year} = cleanTitleForImdbLookup(rawTitle);
  if (query.length < 2) {
    return null;
  }

  const suggestions = await fetchIMDbSuggestions(query, signal);
  const direct = pickBestImdbSuggestion(suggestions, query, mediaType, year);
  if (direct) {
    return direct;
  }

  // Fallback for "Title YYYY" where stripping a release year after the first query helps
  const noTrailingNumber = query.replace(/\s+\d{4}$/, '').trim();
  if (noTrailingNumber.length >= 2 && noTrailingNumber !== query) {
    const fallbackSuggestions = await fetchIMDbSuggestions(
      noTrailingNumber,
      signal,
    );
    return pickBestImdbSuggestion(
      fallbackSuggestions,
      noTrailingNumber,
      mediaType,
      year,
    );
  }

  return null;
};
