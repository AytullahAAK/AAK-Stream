import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {Post} from '../providers/types';

export type CardPresentationVariant =
  | 'poster'
  | 'ranked'
  | 'framed'
  | 'sculpted'
  | 'landscape';

export type SectionPresentationMode =
  | 'spotlightRanked'
  | 'cinemaPoster'
  | 'framedSeries'
  | 'animeSculpted'
  | 'collectionStrip'
  | 'landscapeTheater';

export interface SectionPresentation {
  mode: SectionPresentationMode;
  kicker: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  cardVariant: CardPresentationVariant;
  cardWidth: number;
  cardAspectRatio: number;
  cardRadius: number;
  showRank: boolean;
  gap: number;
}

const parseRatio = (ratio?: number | string, fallback = 2 / 3): number => {
  if (typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0) {
    return ratio;
  }
  if (typeof ratio === 'string') {
    const trimmed = ratio.trim();
    if (trimmed.includes(':') || trimmed.includes('/')) {
      const [w, h] = trimmed.split(/[:/]/).map(Number);
      if (w > 0 && h > 0) return w / h;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
};

const TRENDING_PATTERN =
  /\b(trending|popular|top|hot|featured|spotlight|viral|most\s*watched|best|hits)\b/i;
const LATEST_PATTERN = /\b(new\s*releases?|latest|recent|fresh)\b/i;
const ANIME_PATTERN =
  /\b(anime|animation|donghua|animated|cartoon|manga|ova|subbed)\b/i;
const SERIES_PATTERN =
  /\b(series|tv\s*shows?|tv|shows?|episodes?|seasons?|k-?drama|c-?drama|web\s*series|sitcom|docuseries|mini-?series)\b/i;
const MOVIE_PATTERN =
  /\b(movies?|films?|cinema|hollywood|bollywood|4k|uhd|hdr|bluray|remux|theatrical)\b/i;
const GENRE_PATTERN =
  /\b(genre|action|comedy|thriller|sci-?fi|horror|romance|fantasy|crime|adventure|mystery|family|documentary|hindi|tamil|telugu|dubbed|kids)\b/i;

const MODE_PRESETS: Record<
  SectionPresentationMode,
  Omit<SectionPresentation, 'mode' | 'kicker' | 'icon'>
> = {
  spotlightRanked: {
    cardVariant: 'ranked',
    cardWidth: 146,
    cardAspectRatio: 0.67,
    cardRadius: 18,
    showRank: true,
    gap: 14,
  },
  cinemaPoster: {
    cardVariant: 'poster',
    cardWidth: 136,
    cardAspectRatio: 2 / 3,
    cardRadius: 16,
    showRank: false,
    gap: 14,
  },
  framedSeries: {
    cardVariant: 'framed',
    cardWidth: 156,
    cardAspectRatio: 0.78,
    cardRadius: 18,
    showRank: false,
    gap: 14,
  },
  animeSculpted: {
    cardVariant: 'sculpted',
    cardWidth: 132,
    cardAspectRatio: 0.69,
    cardRadius: 22,
    showRank: false,
    gap: 14,
  },
  collectionStrip: {
    cardVariant: 'poster',
    cardWidth: 118,
    cardAspectRatio: 2 / 3,
    cardRadius: 14,
    showRank: false,
    gap: 12,
  },
  landscapeTheater: {
    cardVariant: 'landscape',
    cardWidth: 236,
    cardAspectRatio: 16 / 10,
    cardRadius: 18,
    showRank: false,
    gap: 14,
  },
};

const makePresentation = (
  mode: SectionPresentationMode,
  kicker: string,
  icon: SectionPresentation['icon'],
  overrides?: Partial<SectionPresentation>,
): SectionPresentation => ({
  mode,
  kicker,
  icon,
  ...MODE_PRESETS[mode],
  ...overrides,
});

/**
 * Assigns a tailored visual presentation for any provider catalog row based on
 * explicit post artwork geometry, section semantics, and home row rhythm.
 */
export const resolveSectionPresentation = ({
  title,
  filter,
  posts,
  rowIndex,
  isSearch = false,
}: {
  title?: string;
  filter?: string;
  posts?: Post[];
  rowIndex?: number;
  isSearch?: boolean;
}): SectionPresentation => {
  const sampleRatio = parseRatio(posts?.[0]?.aspectRatio, 2 / 3);
  if (sampleRatio > 1.2) {
    return makePresentation(
      'landscapeTheater',
      isSearch ? 'RESULTS' : 'WIDESCREEN',
      'monitor-shimmer',
      {cardAspectRatio: sampleRatio},
    );
  }
  if (sampleRatio > 0.85) {
    return makePresentation(
      'framedSeries',
      isSearch ? 'RESULTS' : 'COLLECTION',
      'view-grid-outline',
      {cardWidth: 150, cardAspectRatio: sampleRatio},
    );
  }

  if (isSearch) {
    return makePresentation('cinemaPoster', 'SEARCH MATCH', 'movie-open-outline', {
      cardWidth: 126,
    });
  }

  const label = `${title || ''} ${filter || ''}`.trim();

  if (TRENDING_PATTERN.test(label)) {
    return makePresentation(
      'spotlightRanked',
      rowIndex === 0 ? 'TOP PICKS' : 'TRENDING NOW',
      'fire',
    );
  }
  if (ANIME_PATTERN.test(label)) {
    return makePresentation('animeSculpted', 'ANIME ARCHIVE', 'creation');
  }
  if (SERIES_PATTERN.test(label)) {
    return makePresentation(
      'framedSeries',
      'SERIES & SHOWS',
      'television-classic',
    );
  }
  if (MOVIE_PATTERN.test(label)) {
    return makePresentation('cinemaPoster', 'CINEMA FEATURE', 'filmstrip');
  }
  if (LATEST_PATTERN.test(label)) {
    return makePresentation('spotlightRanked', 'NEW RELEASES', 'fire');
  }
  if (GENRE_PATTERN.test(label)) {
    return makePresentation(
      'collectionStrip',
      'CURATED GENRE',
      'bookmark-multiple-outline',
    );
  }

  // Fallback cadence keeps arbitrary provider catalogs visually distinct without
  // hardcoding provider names or filtering sections out.
  if (rowIndex === 0) {
    return makePresentation('spotlightRanked', 'FEATURED CATALOG', 'compass-outline');
  }
  const slot = typeof rowIndex === 'number' ? rowIndex % 3 : 1;
  if (slot === 2) {
    return makePresentation('framedSeries', 'CURATED PICK', 'cards-outline');
  }
  if (slot === 0) {
    return makePresentation('collectionStrip', 'EXPLORE CATALOG', 'layers-outline');
  }
  return makePresentation('cinemaPoster', 'CATALOG PICK', 'movie-open-outline');
};
