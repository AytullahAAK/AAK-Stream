import axios from 'axios';
import Constants from 'expo-constants';
import {useQuery} from '@tanstack/react-query';
import {settingsStorage} from '../storage';

export type TmdbMediaType = 'movie' | 'tv';

export interface TmdbStoryCastMember {
  id: number | string;
  name: string;
  character?: string;
  profilePath?: string;
}

export interface TmdbStoryCrewMember {
  id: number | string;
  name: string;
  job?: string;
  department?: string;
  profilePath?: string;
}

export interface TmdbStoryEpisode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview?: string;
  airDate?: string;
  runtime?: number;
  stillPath?: string;
  rating?: number;
}

export interface TmdbStoryCollectionItem {
  id: number | string;
  title: string;
  subtitle?: string;
  imagePath?: string;
  seasonNumber?: number;
  episodeCount?: number;
  overview?: string;
  airDate?: string;
  episodes?: TmdbStoryEpisode[];
}

export interface StoryVideo {
  id: string;
  name?: string;
  url?: string;
  thumbnail?: string;
  youtubeKey?: string;
}

export interface RatingHistogramEntry {
  rating: number;
  voteCount: number;
}

export interface FeaturedReview {
  author?: string;
  summary?: string;
  text?: string;
  rating?: number;
  date?: string;
}

export interface RelatedTitle {
  id: string;
  title: string;
  image?: string;
  rating?: number;
  voteCount?: number;
  mediaType: TmdbMediaType;
}

export interface TmdbStoryData {
  id: number | string;
  mediaType: TmdbMediaType;
  title: string;
  tagline?: string;
  overview?: string;
  backdropPath?: string;
  backdropPaths: string[];
  posterPath?: string;
  trailerKey?: string;
  trailerName?: string;
  trailerUrl?: string;
  trailerThumbnail?: string;
  trailers?: StoryVideo[];
  releaseDate?: string;
  runtime?: number;
  genres: string[];
  rating?: number;
  voteCount?: number;
  popularity?: number;
  trendingRank?: number;
  meterRank?: number;
  certification?: string;
  status?: string;
  originalLanguage?: string;
  cast: TmdbStoryCastMember[];
  crew?: TmdbStoryCrewMember[];
  creators: string[];
  companies: string[];
  countries: string[];
  networks: string[];
  spokenLanguages?: string[];
  keywords: string[];
  collectionTitle?: string;
  collectionItems: TmdbStoryCollectionItem[];
  metascore?: number;
  productionBudget?: number;
  openingWeekendGross?: number;
  domesticGross?: number;
  worldwideGross?: number;
  ratingsHistogram?: RatingHistogramEntry[];
  featuredReview?: FeaturedReview;
  reviews?: FeaturedReview[];
  relatedTitles?: RelatedTitle[];
  watchlistCount?: string;
  awardsText?: string;
  totalSeasons?: number;
  totalEpisodes?: number;
  upcomingSeason?: string;
}

interface UseTmdbStoryOptions {
  enabled: boolean;
  imdbId?: string;
  tmdbId?: number | string;
  type?: string;
}

interface TmdbFindResult {
  id: number;
}

const TMDB_API_URL = 'https://api.themoviedb.org/3';

export const getProxyApiUrl = (): string =>
  String(
    Constants.expoConfig?.extra?.proxyApiUrl ||
      process.env.EXPO_PUBLIC_PROXY_API_URL ||
      '',
  ).trim();

export const getTmdbApiKey = (): string =>
  settingsStorage.getTmdbApiKey() ||
  String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();

const getPreferredMediaType = (type?: string): TmdbMediaType =>
  type?.toLowerCase() === 'series' || type?.toLowerCase() === 'tv'
    ? 'tv'
    : 'movie';

const getImagePath = (path?: string | null): string | undefined =>
  path ? (path.startsWith('http') ? path : `https://image.tmdb.org/t/p/w780${path}`) : undefined;

const getMovieCertification = (details: any): string | undefined => {
  const releases = details.release_dates?.results ?? [];
  const country =
    releases.find((item: any) => item.iso_3166_1 === 'US') ?? releases[0];
  return country?.release_dates
    ?.find((item: any) => item.certification)
    ?.certification?.trim();
};

const getTvCertification = (details: any): string | undefined => {
  const ratings = details.content_ratings?.results ?? [];
  const country =
    ratings.find((item: any) => item.iso_3166_1 === 'US') ?? ratings[0];
  return country?.rating?.trim();
};

function parseProxyResponse(json: any): TmdbStoryData | null {
  if (!json?.success) return null;

  const raw = json.raw;
  const aboveTheFold = raw?.aboveTheFoldData;
  const mainColumn = raw?.mainColumnData;

  const isTv = json.type === 'tvSeries' || json.type === 'tvMiniSeries' || json.isSeries === true;
  const mediaType: TmdbMediaType = isTv ? 'tv' : 'movie';

  const primaryVideos = (aboveTheFold?.primaryVideos?.edges?.map((e: any) => e.node) ?? aboveTheFold?.primaryVideos ?? []) as any[];
  const trailersList: StoryVideo[] = [];
  primaryVideos.forEach((v: any, index: number) => {
    const playUrl = v.playbackURLs?.find((p: any) =>
      p.url?.endsWith('.mp4') || p.mimeType?.includes('mp4') || p.videoMimeType?.includes('mp4')
    )?.url ?? v.playbackURLs?.[0]?.url;
    if (playUrl) {
      trailersList.push({
        id: v.id || `video-${index}`,
        name: v.name?.value,
        url: playUrl,
        thumbnail: v.thumbnail?.url,
      });
    }
  });

  const trailer = aboveTheFold?.primaryVideos?.edges?.[0]?.node ?? aboveTheFold?.primaryVideos?.[0];
  const trailerPlayback = trailer?.playbackURLs?.find((p: any) =>
    p.url?.endsWith('.mp4') || p.mimeType?.includes('mp4') || p.videoMimeType?.includes('mp4')
  ) ?? trailer?.playbackURLs?.[0];

  if (trailersList.length === 0 && (trailerPlayback?.url || trailer?.name?.value)) {
    trailersList.push({
      id: 'primary-trailer',
      name: trailer?.name?.value,
      url: trailerPlayback?.url,
      thumbnail: trailer?.thumbnail?.url,
    });
  }

  const histogram = mainColumn?.aggregateRatingsBreakdown?.histogram?.histogramValues;
  const meterRanking = aboveTheFold?.meterRanking;
  const engagementStats = aboveTheFold?.engagementStatistics;
  const awards = mainColumn?.prestigiousAwardSummary;

  const rawCastV2 = mainColumn?.castV2;
  const castCredits: any[] = Array.isArray(rawCastV2)
    ? rawCastV2.flatMap((group: any) => group.credits ?? [])
    : (rawCastV2?.credits ?? rawCastV2?.edges ?? []);

  const cast: TmdbStoryCastMember[] = castCredits.map((credit: any, index: number) => {
    const person = credit.name ?? credit.node?.name ?? credit;
    const character = credit.creditedRoles?.[0]?.characters?.[0]?.name
      ?? credit.characters?.[0]
      ?? credit.character;
    return {
      id: person.id || `proxy-cast-${index}`,
      name: person.nameText ?? person.name ?? '',
      character: character || undefined,
      profilePath: person.primaryImage?.url || undefined,
    };
  }).filter(person => Boolean(person.name));

  if (cast.length === 0) {
    (json.cast ?? []).forEach((person: any, index: number) => {
      if (!person?.name) return;
      cast.push({
        id: person.id || `proxy-legacy-cast-${index}`,
        name: person.name,
        character: person.characters?.[0] || undefined,
        profilePath: person.primaryImage?.url || undefined,
      });
    });
  }

  const featuredReviews = aboveTheFold?.featuredReviews?.edges ?? (Array.isArray(aboveTheFold?.featuredReviews) ? aboveTheFold.featuredReviews : []);
  const reviews: FeaturedReview[] = featuredReviews
    .map((entry: any) => entry?.node ?? entry)
    .filter(Boolean)
    .map((rev: any) => ({
      author: rev.author?.nickName || rev.author?.displayName || undefined,
      summary: rev.summary?.originalText || undefined,
      text: rev.text?.originalText || undefined,
      rating: rev.authorRating || undefined,
      date: rev.submissionDate || undefined,
    }))
    .filter((rev: FeaturedReview) => Boolean(rev.text || rev.summary));
  const featuredReview = reviews[0];

  const principalCredits = mainColumn?.principalCredits ?? [];
  const crew: TmdbStoryCrewMember[] = [];
  const seenCrew = new Set<string>();
  principalCredits.forEach((group: any) => {
    const categoryName = group.category?.text || group.category?.id || undefined;
    (group?.credits ?? []).forEach((credit: any, idx: number) => {
      const person = credit.name ?? credit;
      const name = person?.nameText || person?.name;
      if (!name) return;
      const job = categoryName ? String(categoryName) : undefined;
      const dedupeKey = `${String(name).toLowerCase()}::${String(job || '').toLowerCase()}`;
      if (seenCrew.has(dedupeKey)) return;
      seenCrew.add(dedupeKey);
      crew.push({
        id: person.id || `proxy-crew-${job || 'role'}-${idx}`,
        name,
        job,
        profilePath: person.primaryImage?.url || undefined,
      });
    });
  });

  const creatorGroup = principalCredits.filter((c: any) =>
    ['creator', 'director', 'writer'].includes(c.category?.id)
  );
  const creatorsFromPrincipal = creatorGroup
    .flatMap((group: any) => (group?.credits ?? []).map((c: any) => c.name?.nameText || c.name?.name))
    .filter(Boolean);

  const legacyDirectors = json.credits?.director ?? json.credits?.creator ?? [];
  const creators = Array.from(new Set(
    (creatorsFromPrincipal.length > 0
      ? creatorsFromPrincipal
      : legacyDirectors.map((d: any) => d.name)
    ).filter(Boolean),
  )) as string[];

  const stars = json.credits?.stars ?? [];

  if (cast.length === 0 && stars.length > 0) {
    stars.forEach((s: any, idx: number) => {
      if (s?.name) {
        cast.push({ id: s.id || `proxy-star-${idx}`, name: s.name, profilePath: undefined });
      }
    });
  }

  const episodes = mainColumn?.episodes;
  const currentYear = new Date().getFullYear();
  const years = (episodes?.years ?? []).map((y: any) => y.year).filter(Boolean);
  const futureYears = years.filter((y: number) => y > currentYear);
  const spotlightSeason = parseInt(episodes?.episodeSpotlight?.[0]?.series?.displayableEpisodeNumber?.displayableSeason?.season, 10);
  const totalRawSeasons = episodes?.seasons?.length ?? episodes?.displayableSeasons?.length ?? 0;

  let totalSeasons: number | undefined;
  let upcomingSeason: string | undefined;

  if (isTv) {
    if (json.type === 'tvMiniSeries') {
      totalSeasons = 1;
    } else if (spotlightSeason && spotlightSeason > 0 && spotlightSeason <= totalRawSeasons) {
      totalSeasons = spotlightSeason;
      if (totalRawSeasons > spotlightSeason && futureYears.length > 0) {
        const nextSeasonNum = spotlightSeason + 1;
        const nextYear = futureYears[0];
        upcomingSeason = `Season ${nextSeasonNum} (${nextYear})`;
      }
    } else if (futureYears.length > 0 && totalRawSeasons > 1) {
      const futureSeasonsCount = futureYears.length;
      totalSeasons = Math.max(1, totalRawSeasons - futureSeasonsCount);
      const nextSeasonNum = totalSeasons + 1;
      const nextYear = futureYears[0];
      upcomingSeason = `Season ${nextSeasonNum} (${nextYear})`;
    } else {
      totalSeasons = totalRawSeasons || undefined;
    }
  }
  const totalEpisodes = episodes?.totalEpisodes?.total || episodes?.episodes?.total || undefined;

  let awardsText: string | undefined;
  if (awards) {
    const parts: string[] = [];
    if (awards.wins) parts.push(`${awards.wins} wins`);
    if (awards.nominations) parts.push(`${awards.nominations} nominations`);
    if (awards.award?.text) parts.push(awards.award.text);
    awardsText = parts.join(' · ') || undefined;
  }

  const proxyCompanies = (mainColumn?.production?.edges ?? [])
    .map((edge: any) => edge?.node?.company?.companyText?.text)
    .filter(Boolean);
  const proxyCountries = (mainColumn?.countriesOfOrigin?.countries ?? [])
    .map((country: any) => country?.text || country?.id)
    .filter(Boolean);
  const proxyLanguages = (mainColumn?.spokenLanguages?.spokenLanguages ?? [])
    .map((lang: any) => lang?.text || lang?.id)
    .filter(Boolean);

  const collectionItems: TmdbStoryCollectionItem[] = isTv && Array.isArray(episodes?.seasons)
    ? episodes.seasons
        .map((s: any, idx: number) => {
          const seasonNum = Number(s?.number ?? s?.season ?? idx + 1);
          if (!Number.isFinite(seasonNum) || seasonNum <= 0) return null;
          return {
            id: `${json.id}-s${seasonNum}`,
            title: `Season ${seasonNum}`,
            seasonNumber: seasonNum,
          } satisfies TmdbStoryCollectionItem;
        })
        .filter(
          (item: TmdbStoryCollectionItem | null): item is TmdbStoryCollectionItem =>
            item !== null,
        )
    : [];

  return {
    id: json.id,
    mediaType,
    title: json.title || json.originalTitle || '',
    tagline: undefined,
    overview: json.plot || undefined,
    backdropPaths: (mainColumn?.titleMainImages ?? [])
      .filter((img: any) => img.url && img.width && img.height && img.width / img.height >= 1.25)
      .map((img: any) => img.url),
    posterPath: json.poster?.url || undefined,
    trailerKey: undefined,
    trailerName: trailersList[0]?.name || undefined,
    trailers: trailersList,
    trailerUrl: trailersList[0]?.url || undefined,
    trailerThumbnail: trailersList[0]?.thumbnail || undefined,
    releaseDate: json.releaseDate || undefined,
    runtime: json.runtimeSeconds ? Math.round(json.runtimeSeconds / 60) : undefined,
    genres: json.genres ?? [],
    rating:
      typeof json.rating === 'number'
        ? json.rating
        : json.rating
          ? parseFloat(String(json.rating)) || undefined
          : undefined,
    voteCount: json.voteCount || undefined,
    popularity: undefined,
    trendingRank: undefined,
    meterRank: meterRanking?.currentRank || undefined,
    certification: json.certificate || undefined,
    status: aboveTheFold?.productionStatus?.currentProductionStage?.text || undefined,
    originalLanguage: proxyLanguages[0] || undefined,
    cast,
    crew,
    creators,
    companies: proxyCompanies,
    countries: proxyCountries,
    networks: [],
    spokenLanguages: proxyLanguages,
    keywords: json.keywords ?? [],
    collectionTitle: isTv ? 'Seasons & Episodes' : undefined,
    collectionItems,
    metascore: json.metascore || undefined,
    productionBudget: mainColumn?.productionBudget?.budget?.amount || undefined,
    openingWeekendGross: mainColumn?.openingWeekendGross?.gross?.total?.amount || undefined,
    domesticGross: mainColumn?.lifetimeGross?.total?.amount || undefined,
    worldwideGross: mainColumn?.worldwideGross?.total?.amount || undefined,
    ratingsHistogram: histogram
      ? histogram.map((h: any) => ({ rating: h.rating, voteCount: h.voteCount }))
      : undefined,
    featuredReview,
    reviews,
    relatedTitles: json.raw.mainColumnData?.moreLikeThisTitles
      ? json.raw.mainColumnData.moreLikeThisTitles.map((t: any) => {
          const rawRating = t.ratingsSummary?.aggregateRating;
          const parsedRating =
            typeof rawRating === 'number'
              ? rawRating
              : rawRating
                ? parseFloat(String(rawRating))
                : undefined;
          return {
            id: t.id,
            title: t.titleText || t.originalTitleText,
            image: t.primaryImage?.url || undefined,
            rating:
              parsedRating !== undefined && !isNaN(parsedRating)
                ? parsedRating
                : undefined,
            voteCount: t.ratingsSummary?.voteCount || undefined,
            mediaType: t.titleType?.id === 'tvSeries' ? 'tv' : 'movie',
          };
        })
      : undefined,
    watchlistCount: engagementStats?.watchlistStatistics?.displayableCount || undefined,
    awardsText,
    totalSeasons,
    totalEpisodes,
    upcomingSeason,
  };
}

async function fetchProxyStory(imdbId: string, signal?: AbortSignal): Promise<TmdbStoryData | null> {
  const proxyUrl = getProxyApiUrl();
  if (!proxyUrl) return null;

  try {
    const response = await axios.get(proxyUrl, {
      params: { url: imdbId },
      signal,
      timeout: 15000,
    });
    return parseProxyResponse(response.data);
  } catch (e) {
    console.warn('[Story] Proxy API failed, will try TMDB fallback:', e);
    return null;
  }
}

const resolveTmdbIdentity = async ({
  apiKey,
  imdbId,
  preferredType,
  signal,
  tmdbId,
}: {
  apiKey: string;
  imdbId?: string;
  preferredType: TmdbMediaType;
  signal?: AbortSignal;
  tmdbId?: number | string;
}): Promise<{id: number; mediaType: TmdbMediaType}> => {
  const directId = Number(tmdbId);
  if (Number.isFinite(directId) && directId > 0) {
    return {id: directId, mediaType: preferredType};
  }

  if (!imdbId) {
    throw new Error('No TMDB or IMDb identifier is available');
  }

  const response = await axios.get(`${TMDB_API_URL}/find/${imdbId}`, {
    params: {
      api_key: apiKey,
      external_source: 'imdb_id',
      language: 'en-US',
    },
    signal,
    timeout: 10000,
  });
  const preferredResults: TmdbFindResult[] =
    preferredType === 'tv'
      ? (response.data?.tv_results ?? [])
      : (response.data?.movie_results ?? []);
  const fallbackResults: TmdbFindResult[] =
    preferredType === 'tv'
      ? (response.data?.movie_results ?? [])
      : (response.data?.tv_results ?? []);
  const result = preferredResults[0] ?? fallbackResults[0];
  if (!result?.id) {
    throw new Error('TMDB could not match this IMDb identifier');
  }
  return {
    id: result.id,
    mediaType: preferredResults[0]
      ? preferredType
      : preferredType === 'tv'
        ? 'movie'
        : 'tv',
  };
};

const normalizeStoryData = ({
  collection,
  details,
  mediaType,
  tmdbSeasons,
  trendingRank,
}: {
  collection?: any;
  details: any;
  mediaType: TmdbMediaType;
  tmdbSeasons?: Record<number, any>;
  trendingRank?: number;
}): TmdbStoryData => {
  const isTv = mediaType === 'tv';
  const creditData = isTv ? details.aggregate_credits : details.credits;
  const cast = (creditData?.cast ?? []).map(
    (person: any): TmdbStoryCastMember => ({
      id: person.id,
      name: person.name,
      character: isTv
        ? person.roles?.[0]?.character
        : person.character || undefined,
      profilePath: getImagePath(person.profile_path),
    }),
  );
  const rawCrew = creditData?.crew ?? [];
  const crewList: TmdbStoryCrewMember[] = [];
  const seenCrew = new Set<string>();
  rawCrew.forEach((person: any) => {
    const job = isTv ? person.jobs?.[0]?.job : person.job;
    const dept = person.department;
    const dedupeKey = `${person.id || person.name}::${job || dept || ''}`;
    if (seenCrew.has(dedupeKey) || !person?.name) return;
    seenCrew.add(dedupeKey);
    crewList.push({
      id: person.id,
      name: person.name,
      job: job || undefined,
      department: dept || undefined,
      profilePath: getImagePath(person.profile_path),
    });
  });

  const directors = isTv
    ? (details.created_by ?? []).map((person: any) => person.name)
    : rawCrew
        .filter((person: any) => person.job === 'Director')
        .map((person: any) => person.name);
  const keywordItems = isTv
    ? (details.keywords?.results ?? [])
    : (details.keywords?.keywords ?? []);
  const collectionItems: TmdbStoryCollectionItem[] = isTv
    ? (details.seasons ?? [])
        .filter((s: any) => Number(s?.season_number) > 0)
        .sort((a: any, b: any) => a.season_number - b.season_number)
        .map((season: any): TmdbStoryCollectionItem => {
          const seasonDetail = tmdbSeasons?.[season.season_number];
          const episodes: TmdbStoryEpisode[] = (seasonDetail?.episodes ?? []).map(
            (ep: any): TmdbStoryEpisode => ({
              id: `tmdb-s${season.season_number}e${ep.episode_number}`,
              seasonNumber: season.season_number,
              episodeNumber: ep.episode_number,
              title: ep.name || `Episode ${ep.episode_number}`,
              overview: ep.overview || undefined,
              airDate: ep.air_date || undefined,
              runtime: ep.runtime || undefined,
              stillPath: getImagePath(ep.still_path),
              rating: ep.vote_average || undefined,
            }),
          );
          const count = episodes.length || season.episode_count || 0;
          return {
            id: `tmdb-season-${season.season_number}`,
            title: season.name || `Season ${season.season_number}`,
            subtitle: `${count} ${count === 1 ? 'episode' : 'episodes'}`,
            imagePath: getImagePath(season.poster_path),
            seasonNumber: season.season_number,
            episodeCount: count,
            overview: season.overview || seasonDetail?.overview || undefined,
            airDate: season.air_date || undefined,
            episodes,
          };
        })
    : (collection?.parts ?? []).map((movie: any) => ({
        id: movie.id,
        title: movie.title,
        subtitle: movie.release_date?.slice(0, 4),
        imagePath: getImagePath(movie.poster_path),
      }));
  const backdropPaths = Array.from(
    new Set(
      [
        details.backdrop_path,
        ...(details.images?.backdrops ?? []).map(
          (image: any) => image.file_path,
        ),
      ].filter(Boolean),
    ),
  ) as string[];
  const youtubeVideos = (details.videos?.results ?? []).filter(
    (video: any) => video.site === 'YouTube' && video.key,
  );
  const tmdbTrailers: StoryVideo[] = youtubeVideos
    .filter((v: any) => v.type === 'Trailer' || v.type === 'Teaser' || v.type === 'Clip')
    .map((v: any) => ({
      id: v.id || v.key,
      name: v.name,
      youtubeKey: v.key,
    }));
  const trailer =
    youtubeVideos.find(
      (video: any) => video.type === 'Trailer' && video.official,
    ) ??
    youtubeVideos.find((video: any) => video.type === 'Trailer') ??
    youtubeVideos.find((video: any) => video.type === 'Teaser') ??
    youtubeVideos[0];

  const tmdbReviews = details.reviews?.results ?? [];
  const reviews: FeaturedReview[] = tmdbReviews.map((review: any) => ({
    author: review.author || review.author_details?.username || undefined,
    summary: undefined,
    text: review.content || undefined,
    rating: review.author_details?.rating || undefined,
    date: review.created_at ? String(review.created_at).slice(0, 10) : undefined,
  }));
  const featuredReview = reviews[0];
  const spokenLanguages = (details.spoken_languages ?? [])
    .map((lang: any) => lang.english_name || lang.name)
    .filter(Boolean);

  return {
    id: details.id,
    mediaType,
    title: isTv ? (details.name || '') : (details.title || ''),
    tagline: details.tagline || undefined,
    overview: details.overview || undefined,
    backdropPath: getImagePath(details.backdrop_path),
    backdropPaths,
    posterPath: getImagePath(details.poster_path),
    trailerKey: trailer?.key,
    trailerName: trailer?.name,
    trailers: tmdbTrailers,
    releaseDate: isTv ? details.first_air_date : details.release_date,
    runtime: isTv ? details.episode_run_time?.[0] : details.runtime,
    genres: (details.genres ?? []).map((genre: any) => genre.name),
    rating: details.vote_average || undefined,
    voteCount: details.vote_count || undefined,
    popularity: details.popularity || undefined,
    trendingRank,
    certification: isTv
      ? getTvCertification(details)
      : getMovieCertification(details),
    status: details.status || undefined,
    originalLanguage: details.original_language?.toUpperCase(),
    cast,
    crew: crewList,
    creators: Array.from(new Set(directors)) as string[],
    companies: (details.production_companies ?? []).map(
      (company: any) => company.name,
    ),
    countries: (details.production_countries ?? []).map(
      (country: any) => country.name,
    ),
    networks: (details.networks ?? []).map((network: any) => network.name),
    spokenLanguages,
    keywords: keywordItems.map((item: any) => item.name),
    collectionTitle: isTv
      ? 'Seasons & Episodes'
      : collection?.name || details.belongs_to_collection?.name || undefined,
    collectionItems,
    featuredReview,
    reviews,
    totalSeasons: details.number_of_seasons || (details.seasons ? details.seasons.filter((s: any) => s.season_number > 0).length : undefined),
    totalEpisodes: details.number_of_episodes,
  };
};

const fetchTmdbStory = async ({
  imdbId,
  signal,
  tmdbId,
  type,
}: Omit<UseTmdbStoryOptions, 'enabled'> & {
  signal?: AbortSignal;
}): Promise<TmdbStoryData> => {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    throw new Error('No TMDB API key is configured');
  }

  const identity = await resolveTmdbIdentity({
    apiKey,
    imdbId,
    preferredType: getPreferredMediaType(type),
    signal,
    tmdbId,
  });
  const appendToResponse =
    identity.mediaType === 'tv'
      ? 'aggregate_credits,content_ratings,keywords,external_ids,images,videos,reviews'
      : 'credits,release_dates,keywords,external_ids,images,videos,reviews';
  const detailsResponse = await axios.get(
    `${TMDB_API_URL}/${identity.mediaType}/${identity.id}`,
    {
      params: {
        api_key: apiKey,
        append_to_response: appendToResponse,
        include_image_language: 'en,null',
        language: 'en-US',
      },
      signal,
      timeout: 12000,
    },
  );
  const details = detailsResponse.data;
  const [trendingResult, collectionResult] = await Promise.allSettled([
    axios.get(`${TMDB_API_URL}/trending/${identity.mediaType}/week`, {
      params: {api_key: apiKey, language: 'en-US'},
      signal,
      timeout: 10000,
    }),
    details.belongs_to_collection?.id
      ? axios.get(
          `${TMDB_API_URL}/collection/${details.belongs_to_collection.id}`,
          {
            params: {api_key: apiKey, language: 'en-US'},
            signal,
            timeout: 10000,
          },
        )
      : Promise.resolve(undefined),
  ]);
  const trending =
    trendingResult.status === 'fulfilled'
      ? (trendingResult.value.data?.results ?? [])
      : [];
  const trendingIndex = trending.findIndex(
    (item: any) => item.id === details.id,
  );
  const collection =
    collectionResult.status === 'fulfilled'
      ? collectionResult.value?.data
      : undefined;

  const tmdbSeasons: Record<number, any> = {};
  if (identity.mediaType === 'tv' && Array.isArray(details.seasons)) {
    const regularSeasonNums: number[] = details.seasons
      .map((s: any) => Number(s?.season_number))
      .filter((num: number) => Number.isFinite(num) && num > 0);
    for (let i = 0; i < regularSeasonNums.length; i += 6) {
      const batch = regularSeasonNums.slice(i, i + 6);
      const batchResults = await Promise.allSettled(
        batch.map(seasonNum =>
          axios.get(
            `${TMDB_API_URL}/tv/${identity.id}/season/${seasonNum}`,
            {
              params: {api_key: apiKey, language: 'en-US'},
              signal,
              timeout: 10000,
            },
          ),
        ),
      );
      batchResults.forEach((res, idx) => {
        if (res.status === 'fulfilled' && res.value?.data) {
          tmdbSeasons[batch[idx]] = res.value.data;
        }
      });
    }
  }

  return normalizeStoryData({
    collection,
    details,
    mediaType: identity.mediaType,
    tmdbSeasons,
    trendingRank: trendingIndex >= 0 ? trendingIndex + 1 : undefined,
  });
};

async function fetchCinemetaStory(
  imdbId: string,
  type?: string,
  signal?: AbortSignal,
): Promise<TmdbStoryData | null> {
  const preferred = getPreferredMediaType(type);
  const candidateTypes: Array<'series' | 'movie'> =
    preferred === 'tv' ? ['series', 'movie'] : ['movie', 'series'];

  let meta: any = null;
  let resolvedMediaType: TmdbMediaType = preferred;

  for (const cinemetaType of candidateTypes) {
    try {
      const response = await axios.get(
        `https://v3-cinemeta.strem.io/meta/${cinemetaType}/${encodeURIComponent(imdbId)}.json`,
        { signal, timeout: 10000 },
      );
      if (response.data?.meta?.name) {
        meta = response.data.meta;
        resolvedMediaType =
          meta.type === 'series' || cinemetaType === 'series' ? 'tv' : 'movie';
        break;
      }
    } catch {
      // Try alternate Cinemeta type before failing.
    }
  }

  if (!meta) {
    return null;
  }

  const isTv = resolvedMediaType === 'tv';
  const videos: any[] = Array.isArray(meta.videos) ? meta.videos : [];
  const regularVideos = videos.filter(
    video => typeof video?.season === 'number' && video.season > 0,
  );

  const backdropCandidates = [
    meta.background,
    ...regularVideos
      .map(video => video?.thumbnail)
      .filter((thumb): thumb is string => typeof thumb === 'string' && thumb.length > 0),
  ].filter((url): url is string => typeof url === 'string' && url.length > 0);
  const backdropPaths = Array.from(new Set(backdropCandidates));

  const rawTrailers: StoryVideo[] = [];
  const seenKeys = new Set<string>();
  const addYoutubeTrailer = (ytId: unknown, title?: unknown, fallbackIdx = 0) => {
    const key = typeof ytId === 'string' ? ytId.trim() : '';
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    rawTrailers.push({
      id: `${imdbId}-yt-${fallbackIdx}-${key}`,
      name: typeof title === 'string' && title.trim() ? title.trim() : undefined,
      youtubeKey: key,
    });
  };

  if (Array.isArray(meta.trailerStreams)) {
    meta.trailerStreams.forEach((stream: any, idx: number) =>
      addYoutubeTrailer(stream?.ytId, stream?.title, idx),
    );
  }
  if (Array.isArray(meta.trailers)) {
    meta.trailers.forEach((trailer: any, idx: number) =>
      addYoutubeTrailer(
        trailer?.source,
        trailer?.type ? `${meta.name} · ${trailer.type}` : undefined,
        idx,
      ),
    );
  }

  const rawCastNames: string[] = Array.isArray(meta.cast) && meta.cast.length > 0
    ? meta.cast
    : Array.isArray(meta.links)
      ? meta.links
          .filter((link: any) => link?.category === 'Cast' && link?.name)
          .map((link: any) => String(link.name))
      : [];

  const cast: TmdbStoryCastMember[] = rawCastNames.map((name, index) => ({
    id: `${imdbId}-cast-${index}`,
    name: String(name),
  }));

  const directorList = (Array.isArray(meta.director) ? meta.director : [])
    .filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value: string) => value.trim());
  const writerList = (Array.isArray(meta.writer) ? meta.writer : [])
    .filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value: string) => value.trim());

  const crew: TmdbStoryCrewMember[] = [
    ...directorList.map((name: string, idx: number) => ({
      id: `${imdbId}-dir-${idx}`,
      name,
      job: 'Director',
    })),
    ...writerList.map((name: string, idx: number) => ({
      id: `${imdbId}-wri-${idx}`,
      name,
      job: 'Writer',
    })),
  ];

  const creators = Array.from(new Set([...directorList, ...writerList]));

  const countries =
    typeof meta.country === 'string'
      ? meta.country
          .split(',')
          .map((part: string) => part.trim())
          .filter(Boolean)
      : [];

  const spokenLanguages =
    typeof meta.language === 'string'
      ? meta.language
          .split(',')
          .map((part: string) => part.trim())
          .filter(Boolean)
      : Array.isArray(meta.language)
        ? meta.language.filter(Boolean)
        : [];

  const runtimeMatch = String(meta.runtime || '').match(/\d+/);
  const runtime = runtimeMatch ? parseInt(runtimeMatch[0], 10) : undefined;
  const parsedRating = meta.imdbRating ? parseFloat(String(meta.imdbRating)) : NaN;

  const seasonMap = new Map<
    number,
    { image?: string; episodes: TmdbStoryEpisode[] }
  >();
  if (isTv) {
    regularVideos.forEach((video, idx) => {
      const seasonNum = Number(video.season);
      const epNum = Number(video.episode ?? video.number ?? idx + 1);
      const prev = seasonMap.get(seasonNum) ?? { image: undefined, episodes: [] };
      const episodeTitle =
        String(video.name || video.title || `Episode ${epNum}`).trim();
      prev.episodes.push({
        id: String(video.id || `${imdbId}-s${seasonNum}e${epNum}`),
        seasonNumber: seasonNum,
        episodeNumber: Number.isFinite(epNum) ? epNum : prev.episodes.length + 1,
        title: episodeTitle,
        overview: typeof video.overview === 'string' ? video.overview.trim() : undefined,
        airDate: typeof video.released === 'string' ? video.released.slice(0, 10) : undefined,
        stillPath: video.thumbnail || undefined,
      });
      seasonMap.set(seasonNum, {
        image: prev.image || video.thumbnail || undefined,
        episodes: prev.episodes,
      });
    });
  }
  const collectionItems: TmdbStoryCollectionItem[] = Array.from(seasonMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seasonNum, info]) => {
      const sortedEpisodes = [...info.episodes].sort(
        (a, b) => a.episodeNumber - b.episodeNumber,
      );
      return {
        id: `${imdbId}-s${seasonNum}`,
        title: `Season ${seasonNum}`,
        subtitle: `${sortedEpisodes.length} ${sortedEpisodes.length === 1 ? 'episode' : 'episodes'}`,
        imagePath: info.image || meta.poster || undefined,
        seasonNumber: seasonNum,
        episodeCount: sortedEpisodes.length,
        airDate: sortedEpisodes[0]?.airDate,
        episodes: sortedEpisodes,
      };
    });

  return {
    id: meta.imdb_id || meta.id || imdbId,
    mediaType: resolvedMediaType,
    title: meta.name || '',
    overview: meta.description || undefined,
    backdropPath: meta.background || backdropPaths[0],
    backdropPaths,
    posterPath: meta.poster || undefined,
    trailerKey: rawTrailers[0]?.youtubeKey,
    trailerName: rawTrailers[0]?.name,
    trailers: rawTrailers,
    releaseDate: meta.released ? String(meta.released).slice(0, 10) : meta.releaseInfo || undefined,
    runtime: Number.isFinite(runtime) && runtime ? runtime : undefined,
    genres: Array.isArray(meta.genres) ? meta.genres.filter(Boolean) : [],
    rating: Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : undefined,
    popularity: typeof meta.popularity === 'number' ? meta.popularity : undefined,
    originalLanguage: spokenLanguages[0] || undefined,
    cast,
    crew,
    creators,
    companies: [],
    countries,
    networks: [],
    spokenLanguages,
    keywords: [],
    collectionTitle: isTv && collectionItems.length > 0 ? 'Seasons & Episodes' : undefined,
    collectionItems,
    awardsText: typeof meta.awards === 'string' && meta.awards.trim() ? meta.awards.trim() : undefined,
    totalSeasons: seasonMap.size || undefined,
    totalEpisodes: regularVideos.length || undefined,
  };
}

function mergeStoryData(primary: TmdbStoryData, fallback: TmdbStoryData): TmdbStoryData {
  // Enrich missing cast portraits and add any additional cast members from fallback.
  const portraitByName = new Map<string, string>();
  fallback.cast.forEach(c => {
    if (c.profilePath) portraitByName.set(c.name.trim().toLowerCase(), c.profilePath);
  });
  const seenCast = new Set<string>();
  const mergedCast: TmdbStoryCastMember[] = [];
  primary.cast.forEach(c => {
    const key = c.name.trim().toLowerCase();
    seenCast.add(key);
    mergedCast.push({
      ...c,
      profilePath: c.profilePath || portraitByName.get(key),
    });
  });
  fallback.cast.forEach(c => {
    const key = c.name.trim().toLowerCase();
    if (!seenCast.has(key)) {
      seenCast.add(key);
      mergedCast.push(c);
    }
  });

  // Merge collection/seasons so episodes are always present when either source has them.
  const fallbackSeasonsByNum = new Map<number, TmdbStoryCollectionItem>();
  fallback.collectionItems.forEach(item => {
    if (item.seasonNumber) fallbackSeasonsByNum.set(item.seasonNumber, item);
  });
  let mergedCollections = primary.collectionItems.length > 0
    ? primary.collectionItems.map(item => {
        const fb = item.seasonNumber ? fallbackSeasonsByNum.get(item.seasonNumber) : undefined;
        if (!fb) return item;
        const episodes = item.episodes && item.episodes.length > 0 ? item.episodes : fb.episodes;
        return {
          ...fb,
          ...item,
          episodes,
          episodeCount: item.episodeCount || episodes?.length || fb.episodeCount,
          subtitle: item.subtitle || fb.subtitle,
          imagePath: item.imagePath || fb.imagePath,
        };
      })
    : fallback.collectionItems;

  if (primary.mediaType === 'tv' && fallback.collectionItems.length > mergedCollections.length) {
    const existingSeasons = new Set(mergedCollections.map(c => c.seasonNumber).filter(Boolean));
    mergedCollections = [
      ...mergedCollections,
      ...fallback.collectionItems.filter(c => c.seasonNumber && !existingSeasons.has(c.seasonNumber)),
    ].sort((a, b) => (a.seasonNumber ?? 0) - (b.seasonNumber ?? 0));
  }

  return {
    ...fallback,
    ...primary,
    cast: mergedCast,
    crew: (primary.crew && primary.crew.length > 0) ? primary.crew : fallback.crew,
    creators: primary.creators.length > 0 ? primary.creators : fallback.creators,
    companies: primary.companies.length > 0 ? primary.companies : fallback.companies,
    countries: primary.countries.length > 0 ? primary.countries : fallback.countries,
    networks: primary.networks.length > 0 ? primary.networks : fallback.networks,
    spokenLanguages: (primary.spokenLanguages && primary.spokenLanguages.length > 0) ? primary.spokenLanguages : fallback.spokenLanguages,
    keywords: primary.keywords.length > 0 ? primary.keywords : fallback.keywords,
    awardsText: primary.awardsText || fallback.awardsText,
    collectionTitle: primary.collectionTitle || fallback.collectionTitle,
    collectionItems: mergedCollections,
    totalSeasons: primary.totalSeasons || fallback.totalSeasons,
    totalEpisodes: primary.totalEpisodes || fallback.totalEpisodes,
    reviews: (primary.reviews && primary.reviews.length > 0) ? primary.reviews : fallback.reviews,
    featuredReview: primary.featuredReview || fallback.featuredReview,
  };
}

export const fetchStoryData = async (
  options: Omit<UseTmdbStoryOptions, 'enabled'> & { signal?: AbortSignal },
): Promise<TmdbStoryData> => {
  const userTmdbKey = settingsStorage.getTmdbApiKey();
  const hasCustomTmdbKey = Boolean(userTmdbKey);
  const proxyApiUrl = getProxyApiUrl();
  const envKey = String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();
  const cinemetaPromise = options.imdbId?.startsWith('tt')
    ? fetchCinemetaStory(options.imdbId, options.type, options.signal).catch(() => null)
    : Promise.resolve(null);

  // If user explicitly configured custom TMDB key, use TMDB directly + enrich with Cinemeta if needed.
  if (hasCustomTmdbKey) {
    const [tmdbResult, cinemeta] = await Promise.all([
      fetchTmdbStory(options),
      cinemetaPromise,
    ]);
    return cinemeta ? mergeStoryData(tmdbResult, cinemeta) : tmdbResult;
  }

  // If proxy API URL is present in env, try proxy API first + enrich with Cinemeta/TMDB if needed.
  if (proxyApiUrl && options.imdbId) {
    const [proxyResult, cinemeta] = await Promise.all([
      fetchProxyStory(options.imdbId, options.signal),
      cinemetaPromise,
    ]);
    if (proxyResult) {
      return cinemeta ? mergeStoryData(proxyResult, cinemeta) : proxyResult;
    }
  }

  // Fallback to TMDB if proxy is not configured in env or if proxy failed / no imdbId
  if (envKey || userTmdbKey) {
    const [tmdbResult, cinemeta] = await Promise.all([
      fetchTmdbStory(options),
      cinemetaPromise,
    ]);
    return cinemeta ? mergeStoryData(tmdbResult, cinemeta) : tmdbResult;
  }

  if (options.imdbId?.startsWith('tt')) {
    const cinemetaResult = await cinemetaPromise;
    if (cinemetaResult) {
      return cinemetaResult;
    }
  }

  throw new Error('Could not fetch metadata. No proxy available and no TMDB API key configured.');
};

export const useTmdbStory = ({
  enabled,
  imdbId,
  tmdbId,
  type,
}: UseTmdbStoryOptions) => {
  const apiKeyRevision = settingsStorage.getTmdbApiKeyRevision();

  return useQuery({
    queryKey: [
      'tmdbStory',
      tmdbId || '',
      imdbId || '',
      type || '',
      apiKeyRevision,
    ],
    queryFn: ({signal}) => fetchStoryData({imdbId, signal, tmdbId, type}),
    enabled: enabled && Boolean(tmdbId || imdbId),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 48 * 60 * 60 * 1000,
    retry: 1,
  });
};
