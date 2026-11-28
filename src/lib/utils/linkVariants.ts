import type {Link} from '../providers/types';

export interface ParsedLinkVariant {
  index: number;
  key: string;
  link: Link;
  season?: string;
  language?: string;
  languages: string[];
  quality?: string;
  tags: string[];
}

export interface LinkVariantAnalysis {
  entries: ParsedLinkVariant[];
  seasons: string[];
  languages: string[];
  qualities: string[];
  hasMultipleSeasons: boolean;
  hasMultipleLanguages: boolean;
  hasMultipleQualities: boolean;
  hasStructuredVariants: boolean;
  hasUnlabeledSeasons: boolean;
  hasUnlabeledLanguages: boolean;
  hasUnlabeledQualities: boolean;
}

export interface LinkVariantFilterCriteria {
  season?: string;
  language?: string;
  quality?: string;
  searchQuery?: string;
}

export const VARIANT_FILTER_ALL = '__all__';
export const VARIANT_FILTER_OTHER = '__other__';

const RESOLUTION_PATTERNS: Array<{regex: RegExp; label: string}> = [
  {regex: /\b(?:4k|2160p?|uhd)\b/i, label: '4K UHD'},
  {regex: /\b(?:2k|1440p?|qhd)\b/i, label: '1440p'},
  {regex: /\b(?:1080p?|fhd|full\s*hd)\b/i, label: '1080p'},
  {regex: /\b(?:720p?)\b/i, label: '720p'},
  {regex: /\b(?:540p?)\b/i, label: '540p'},
  {regex: /\b(?:480p?|sd)\b/i, label: '480p'},
  {regex: /\b(?:360p?)\b/i, label: '360p'},
];

const EXTRA_TAG_PATTERNS: Array<{regex: RegExp; label: string}> = [
  {regex: /\b(?:dolby\s*vision|dovi)\b/i, label: 'Dolby Vision'},
  {regex: /\b(?:hdr10\+|hdr10|hdr)\b/i, label: 'HDR'},
  {regex: /\b(?:10[\s.-]?bit)\b/i, label: '10-bit'},
  {regex: /\b(?:60[\s.-]?fps)\b/i, label: '60fps'},
  {regex: /\b(?:hevc|h\.?265|x265)\b/i, label: 'HEVC'},
  {regex: /\b(?:h\.?264|x264|avc)\b/i, label: 'x264'},
  {regex: /\b(?:av1)\b/i, label: 'AV1'},
  {regex: /\b(?:blu[\s.-]?ray|bdrip|remux)\b/i, label: 'BluRay'},
  {regex: /\b(?:web[\s.-]?dl|webrip)\b/i, label: 'WEB-DL'},
  {regex: /\b(?:hdcam|hdtc|camrip|cam)\b/i, label: 'CAM'},
  {regex: /\b(?:atmos|ddp?5\.?1|dd\+?|dts|truehd)\b/i, label: 'Surround'},
];

const LANGUAGE_PATTERNS: Array<{regex: RegExp; label: string}> = [
  {regex: /\b(?:original(?:\s*audio)?|orig(?:\s*audio)?)\b/i, label: 'Original Audio'},
  {regex: /\b(?:dual[\s._-]*audio)\b/i, label: 'Dual Audio'},
  {regex: /\b(?:multi[\s._-]*(?:audio|lang(?:uage)?))\b/i, label: 'Multi Audio'},
  {regex: /\b(?:multi[\s._-]*sub(?:s|titles?)?|msub)\b/i, label: 'Multi Sub'},
  {regex: /\b(?:eng(?:lish)?[\s._-]*sub(?:s|titles?)?|esub(?:s)?|softsub|hardsub|subtitled|subtitles?|subbed)\b/i, label: 'Subtitles'},
  {regex: /\b(?:hindi[\s._-]*dub(?:bed)?)\b/i, label: 'Hindi Dub'},
  {regex: /\b(?:hindi|hin)\b/i, label: 'Hindi'},
  {regex: /\b(?:eng(?:lish)?[\s._-]*dub(?:bed)?)\b/i, label: 'English Dub'},
  {regex: /\b(?:english|eng)\b/i, label: 'English'},
  {regex: /\b(?:bengali|bangla)\b/i, label: 'Bengali'},
  {regex: /\b(?:tamil)\b/i, label: 'Tamil'},
  {regex: /\b(?:telugu)\b/i, label: 'Telugu'},
  {regex: /\b(?:malayalam)\b/i, label: 'Malayalam'},
  {regex: /\b(?:kannada)\b/i, label: 'Kannada'},
  {regex: /\b(?:marathi)\b/i, label: 'Marathi'},
  {regex: /\b(?:punjabi)\b/i, label: 'Punjabi'},
  {regex: /\b(?:urdu)\b/i, label: 'Urdu'},
  {regex: /\b(?:japanese|jpn)\b/i, label: 'Japanese'},
  {regex: /\b(?:korean|kor)\b/i, label: 'Korean'},
  {regex: /\b(?:chinese|mandarin|cantonese)\b/i, label: 'Chinese'},
  {regex: /\b(?:spanish|latino|castellano)\b/i, label: 'Spanish'},
  {regex: /\b(?:french|vf|vostfr)\b/i, label: 'French'},
  {regex: /\b(?:german)\b/i, label: 'German'},
  {regex: /\b(?:italian)\b/i, label: 'Italian'},
  {regex: /\b(?:portuguese)\b/i, label: 'Portuguese'},
  {regex: /\b(?:russian)\b/i, label: 'Russian'},
  {regex: /\b(?:arabic)\b/i, label: 'Arabic'},
  {regex: /\b(?:turkish)\b/i, label: 'Turkish'},
  {regex: /\b(?:indonesian|indo)\b/i, label: 'Indonesian'},
  {regex: /\b(?:dubbed|dub)\b/i, label: 'Dubbed'},
];

const SEASON_REGEX =
  /\b(?:season\s*0*(\d{1,3})|s0*(\d{1,3})(?!\d)|part\s*0*(\d{1,2})|vol(?:ume)?\.?\s*0*(\d{1,2})|specials?|ova)\b/i;

export const getLinkEntryKey = (link: Link, index: number): string =>
  `${index}:${link.episodesLink || link.directLinks?.[0]?.link || ''}:${link.quality || ''}:${link.title || ''}`;

export const isSameLinkEntry = (
  a: Link | undefined | null,
  b: Link | undefined | null,
): boolean => {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.episodesLink && b.episodesLink) {
    return (
      a.episodesLink === b.episodesLink &&
      a.title === b.title &&
      (a.quality || '') === (b.quality || '')
    );
  }
  const aFirstDirect = a.directLinks?.[0]?.link;
  const bFirstDirect = b.directLinks?.[0]?.link;
  if (aFirstDirect && bFirstDirect) {
    return (
      aFirstDirect === bFirstDirect &&
      a.title === b.title &&
      (a.quality || '') === (b.quality || '')
    );
  }
  return a.title === b.title && (a.quality || '') === (b.quality || '');
};

export const findMatchingLinkIndex = (
  linkList: Link[],
  target: Link | undefined | null,
): number => {
  if (!linkList || linkList.length === 0 || !target) return -1;
  const byRef = linkList.findIndex(item => item === target);
  if (byRef >= 0) return byRef;
  const byExact = linkList.findIndex(item => isSameLinkEntry(item, target));
  if (byExact >= 0) return byExact;
  return linkList.findIndex(item => item.title === target.title);
};

export const extractQualityFromLink = (link: Link): string | undefined => {
  const combined = [link.quality, link.title].filter(Boolean).join(' ');
  for (const entry of RESOLUTION_PATTERNS) {
    if (entry.regex.test(combined)) {
      return entry.label;
    }
  }
  for (const entry of EXTRA_TAG_PATTERNS) {
    if (entry.regex.test(combined)) {
      return entry.label;
    }
  }
  const explicit = link.quality?.trim();
  if (explicit && explicit.toLowerCase() !== 'default') {
    return /^\d{3,4}$/.test(explicit) ? `${explicit}p` : explicit;
  }
  return undefined;
};

export const extractExtraTagsFromLink = (
  link: Link,
  primaryQuality?: string,
): string[] => {
  const combined = [link.quality, link.title].filter(Boolean).join(' ');
  const found: string[] = [];
  for (const entry of EXTRA_TAG_PATTERNS) {
    if (
      entry.regex.test(combined) &&
      entry.label !== primaryQuality &&
      !found.includes(entry.label)
    ) {
      found.push(entry.label);
    }
  }
  return found;
};

export const extractLanguagesFromLink = (link: Link): string[] => {
  const title = link.title || '';
  const found: string[] = [];
  for (const entry of LANGUAGE_PATTERNS) {
    if (!entry.regex.test(title)) {
      continue;
    }
    // Avoid adding generic language/dub labels when the specific form matched.
    if (entry.label === 'Hindi' && found.includes('Hindi Dub')) {
      continue;
    }
    if (entry.label === 'English' && found.includes('English Dub')) {
      continue;
    }
    if (
      entry.label === 'Dubbed' &&
      (found.includes('Hindi Dub') || found.includes('English Dub'))
    ) {
      continue;
    }
    if (!found.includes(entry.label)) {
      found.push(entry.label);
    }
  }
  return found;
};

export const extractLanguageFromLink = (link: Link): string | undefined => {
  const found = extractLanguagesFromLink(link);
  if (found.length === 0) {
    return undefined;
  }
  return found.join(' · ');
};

export const extractSeasonFromLink = (link: Link): string | undefined => {
  const title = (link.title || '').trim();
  if (!title || title.toLowerCase() === 'default') {
    return undefined;
  }
  const match = SEASON_REGEX.exec(title);
  if (match) {
    const seasonNum = match[1] || match[2];
    if (seasonNum) {
      return `Season ${Number(seasonNum)}`;
    }
    if (match[3]) {
      return `Part ${Number(match[3])}`;
    }
    if (match[4]) {
      return `Vol ${Number(match[4])}`;
    }
    return match[0].trim();
  }
  return undefined;
};

const uniqueOrdered = (values: Array<string | undefined>): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (value && !seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  }
  return result;
};

export const analyzeLinkVariants = (linkList: Link[]): LinkVariantAnalysis => {
  const entries: ParsedLinkVariant[] = (linkList || []).map((link, index) => {
    const season = extractSeasonFromLink(link);
    const languages = extractLanguagesFromLink(link);
    const quality = extractQualityFromLink(link);
    const tags = extractExtraTagsFromLink(link, quality);
    return {
      index,
      key: getLinkEntryKey(link, index),
      link,
      season,
      language: languages.length > 0 ? languages.join(' · ') : undefined,
      languages,
      quality,
      tags,
    };
  });

  const seasons = uniqueOrdered(entries.map(item => item.season));
  const languages = uniqueOrdered(entries.flatMap(item => item.languages));
  const qualities = uniqueOrdered(entries.map(item => item.quality));

  return {
    entries,
    seasons,
    languages,
    qualities,
    hasMultipleSeasons: seasons.length > 1,
    hasMultipleLanguages: languages.length > 1,
    hasMultipleQualities: qualities.length > 1,
    hasStructuredVariants:
      seasons.length > 1 || languages.length > 1 || qualities.length > 1,
    hasUnlabeledSeasons: entries.some(item => !item.season),
    hasUnlabeledLanguages: entries.some(item => item.languages.length === 0),
    hasUnlabeledQualities: entries.some(item => !item.quality),
  };
};

export const filterLinkVariants = (
  analysis: LinkVariantAnalysis,
  filters: LinkVariantFilterCriteria,
): ParsedLinkVariant[] => {
  const seasonFilter = filters.season;
  const languageFilter = filters.language;
  const qualityFilter = filters.quality;
  const query = filters.searchQuery?.trim().toLowerCase() || '';

  return analysis.entries.filter(entry => {
    if (seasonFilter && seasonFilter !== VARIANT_FILTER_ALL) {
      if (seasonFilter === VARIANT_FILTER_OTHER) {
        if (entry.season) return false;
      } else if (entry.season !== seasonFilter) {
        return false;
      }
    }

    if (languageFilter && languageFilter !== VARIANT_FILTER_ALL) {
      if (languageFilter === VARIANT_FILTER_OTHER) {
        if (entry.languages.length > 0) return false;
      } else if (!entry.languages.includes(languageFilter)) {
        return false;
      }
    }

    if (qualityFilter && qualityFilter !== VARIANT_FILTER_ALL) {
      if (qualityFilter === VARIANT_FILTER_OTHER) {
        if (entry.quality) return false;
      } else if (entry.quality !== qualityFilter) {
        return false;
      }
    }

    if (query) {
      const searchable = [
        entry.link.title,
        entry.link.quality,
        entry.season,
        entry.languages.join(' '),
        entry.tags.join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }

    return true;
  });
};

export const findMatchingLinkVariant = (
  analysis: LinkVariantAnalysis,
  desired: {season?: string; language?: string; quality?: string},
  currentLink?: Link,
): Link | undefined => {
  const {entries} = analysis;
  if (entries.length === 0) return undefined;

  let best: ParsedLinkVariant | undefined;
  let bestScore = -Infinity;

  for (const entry of entries) {
    let score = 0;
    if (desired.season) {
      score += entry.season === desired.season ? 8 : -4;
    }
    if (desired.language) {
      score += entry.languages.includes(desired.language) ? 4 : -1;
    }
    if (desired.quality) {
      score += entry.quality === desired.quality ? 2 : 0;
    }
    if (currentLink && isSameLinkEntry(entry.link, currentLink)) {
      score += 0.1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return best?.link ?? entries[0].link;
};
