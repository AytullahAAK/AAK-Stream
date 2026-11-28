import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

const mockStorage = new Map<string, string>();
const mockCache = new Map<string, string>();
const mockGetMetaData = jest.fn();
const mockAxiosGet = jest.fn();

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockAxiosGet(...args),
    isCancel: () => false,
  },
  get: (...args: unknown[]) => mockAxiosGet(...args),
  isCancel: () => false,
}));
jest.mock('../src/lib/storage/StorageService', () => ({
  createZustandStorage: () => ({
    getItem: (key: string) => mockStorage.get(key) || null,
    setItem: (key: string, value: string) => mockStorage.set(key, value),
    removeItem: (key: string) => mockStorage.delete(key),
  }),
}));
jest.mock('../src/lib/storage', () => ({
  cacheStorage: {
    getString: (key: string) => mockCache.get(key),
    setString: (key: string, value: string) => mockCache.set(key, value),
  },
  settingsStorage: {
    getTmdbApiKey: () => '',
    getTmdbApiKeyRevision: () => 0,
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {extra: {}}},
}));
jest.mock('expo/virtual/env', () => ({
  env: {},
}));
jest.mock('../src/lib/services/ProviderManager', () => ({
  providerManager: {
    getMetaData: (args: unknown) => mockGetMetaData(args),
  },
}));
jest.mock('../src/lib/localContent/files', () => ({
  listLocalFolder: jest.fn(),
}));
jest.mock('../src/lib/zustand/localContentStore', () => ({
  __esModule: true,
  default: (selector: any) => selector({titles: []}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0}),
}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/theme/M3PaletteContext', () => ({
  useM3HostTheme: () => ({}),
  useM3Colors: () => ({
    background: '#F1EFEA',
    surface: '#EDEAE3',
    surfaceContainer: '#F4F1EB',
    surfaceContainerLow: '#FAF8F4',
    surfaceContainerHigh: '#EAE6DE',
    primary: '#181A1F',
    onPrimary: '#F7F5F0',
    primaryContainer: '#E0DBD1',
    onPrimaryContainer: '#181A1F',
    secondaryContainer: '#DFDBD2',
    onSecondaryContainer: '#181A1F',
    onBackground: '#181A1F',
    onSurface: '#181A1F',
    onSurfaceVariant: '#5D616B',
    outlineVariant: '#D6D2C9',
  }),
}));
jest.mock('../src/components/Skeleton', () => 'Skeleton');
jest.mock('../src/lib/tv/useTVFocusBorderColor', () => ({
  useTVFocusBorderColor: () => '#181A1F',
}));
jest.mock('../src/lib/tv', () => ({isTV: false}));
jest.mock('../src/lib/zustand/tvNavigationStore', () => ({
  __esModule: true,
  default: {getState: () => ({setActiveScreenFocusHandle: jest.fn()})},
}));
jest.mock('../src/components/tv', () => {
  const ReactMock = require('react');
  const {Pressable} = require('react-native');
  return {
    TVFocusGuide: 'TVFocusGuide',
    TVFocusable: (props: any) => ReactMock.createElement(Pressable, props),
  };
});
jest.mock('../src/components/metadata/MetadataPicker', () => {
  const ReactMock = require('react');
  const {Pressable} = require('react-native');
  return {
    MetadataPicker: 'MetadataPicker',
    ImportAction: ({label, onPress}: any) =>
      ReactMock.createElement(Pressable, {accessibilityLabel: label, onPress}),
  };
});

import {
  cleanTitleForImdbLookup,
  resolveImdbMatchFromTitle,
} from '../src/lib/services/imdbSuggestions';
import {useContentDetails} from '../src/lib/hooks/useContentInfo';
import useMetadataOverrideStore from '../src/lib/zustand/metadataOverrideStore';
import ProviderMetadataDialog from '../src/components/metadata/ProviderMetadataDialog';
import ContentOverview from '../src/screens/home/components/ContentOverview';
import {fetchStoryData} from '../src/lib/hooks/useTmdbStory';
import CastPage from '../src/screens/home/components/story/CastPage';

const flush = async () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 40));
  });

describe('IMDb default metadata & Explore restoration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockCache.clear();
    useMetadataOverrideStore.setState({overrides: {}, sourceModes: {}});
  });

  it('cleans noisy streaming release titles while preserving numbered titles like Blade Runner 2099', () => {
    expect(cleanTitleForImdbLookup('Stranger Things [Hindi] S1-S5').query).toBe(
      'Stranger Things',
    );
    expect(
      cleanTitleForImdbLookup('Blade Runner 2099 [2160p WEB-DL]'),
    ).toEqual({query: 'Blade Runner 2099', year: undefined});
    expect(
      cleanTitleForImdbLookup('Interstellar (2014) [Dual Audio] 1080p'),
    ).toEqual({query: 'Interstellar', year: 2014});
  });

  it('prefers IMDb metadata by default even when provider populateMeta is false and imdbId is omitted', async () => {
    const providerLink = 'https://provider.test/stranger-things';
    mockGetMetaData.mockResolvedValue({
      title: 'Stranger Things [Hindi] S1-S5',
      image: 'https://provider.test/poster.jpg',
      synopsis: 'Provider synopsis',
      type: 'series',
      populateMeta: false,
      rating: '6.1',
      linkList: [{title: 'Hindi', episodesLink: '/hi'}],
    });
    mockAxiosGet.mockImplementation((url: string) => {
      if (url.includes('v3.sg.media-imdb.com/suggestion')) {
        return Promise.resolve({
          data: {
            d: [
              {
                id: 'tt4574334',
                l: 'Stranger Things',
                q: 'TV series',
                y: 2016,
              },
            ],
          },
        });
      }
      if (url.includes('v3-cinemeta.strem.io/meta/series/tt4574334.json')) {
        return Promise.resolve({
          data: {
            meta: {
              id: 'tt4574334',
              name: 'Stranger Things',
              description: 'Official IMDb synopsis',
              poster: 'https://imdb.test/poster.jpg',
              background: 'https://imdb.test/bg.jpg',
              imdbRating: '8.7',
              genres: ['Drama', 'Fantasy'],
              year: '2016–2025',
            },
          },
        });
      }
      return Promise.resolve({data: null});
    });

    const match = await resolveImdbMatchFromTitle(
      'Stranger Things [Hindi] S1-S5',
      'series',
    );
    expect(match?.imdbId).toBe('tt4574334');

    let details!: ReturnType<typeof useContentDetails>;
    const Probe = () => {
      details = useContentDetails(providerLink, 'moviebox');
      return null;
    };

    const client = new QueryClient({
      defaultOptions: {queries: {retry: false}},
    });
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      );
    });
    await flush();
    await flush();

    expect(details.meta?.name).toBe('Stranger Things');
    expect(details.meta?.description).toBe('Official IMDb synopsis');
    expect(details.meta?.imdbRating).toBe('8.7');
    expect(details.info?.imdbId).toBe('tt4574334');
    expect(details.metadataSource).toBe('imdb');
    // Playback links from provider must remain completely intact.
    expect(details.info?.linkList).toEqual([
      {title: 'Hindi', episodesLink: '/hi'},
    ]);

    act(() => tree.unmount());
    client.clear();
  });

  it('reveals Explore beside Save after Edit Metadata even when initially in provider metadata mode', async () => {
    const providerLink = 'https://provider.test/no-imdb-movie';
    const rawInfo = {
      title: 'Obscure Release',
      image: 'https://provider.test/poster.jpg',
      synopsis: 'Provider synopsis',
      type: 'movie',
      populateMeta: false,
      linkList: [{title: 'Default', directLinks: []}],
    };
    mockGetMetaData.mockResolvedValue(rawInfo);
    mockAxiosGet.mockResolvedValue({data: null});

    useMetadataOverrideStore
      .getState()
      .setMetadataSourceMode('providerA', providerLink, 'provider');

    const onOpenStory = jest.fn();
    let details!: ReturnType<typeof useContentDetails>;

    const Harness = () => {
      details = useContentDetails(providerLink, 'providerA');
      const storyId = details.info?.imdbId;
      return (
        <>
          <ContentOverview
            inLibrary={false}
            isLoading={false}
            providerName="ProviderA"
            title={details.meta?.name || details.info?.title}
            synopsis={details.meta?.description || details.info?.synopsis || ''}
            synopsisLoading={false}
            readMore={false}
            onBack={() => {}}
            onSearchTitle={() => {}}
            onToggleLibrary={() => {}}
            onToggleSynopsis={() => {}}
            onOpenStory={storyId ? onOpenStory : undefined}
          />
          {details.info && (
            <ProviderMetadataDialog
              visible
              onClose={() => {}}
              info={details.info}
              provider="providerA"
              link={providerLink}
            />
          )}
        </>
      );
    };

    const client = new QueryClient({
      defaultOptions: {queries: {retry: false}},
    });
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={client}>
          <Harness />
        </QueryClientProvider>,
      );
    });
    await flush();

    // Initially in Provider mode without imdbId -> Save is shown, Explore is not.
    expect(
      tree.root.findByProps({accessibilityLabel: 'Save to Library'}),
    ).toBeTruthy();
    expect(
      tree.root.findAllByProps({accessibilityLabel: 'Explore'}),
    ).toHaveLength(0);

    // Three-dot menu -> Edit metadata -> choose IMDb match.
    await act(async () => {
      tree.root
        .findAllByProps({accessibilityLabel: 'Edit metadata'})[0]
        .props.onPress();
    });
    await act(async () => {
      tree.root.findByType('MetadataPicker' as any).props.onChoose({
        imdbId: 'tt9876543',
        type: 'movie',
        title: 'Matched Movie',
        poster: 'https://imdb.test/matched.jpg',
        description: 'Matched synopsis',
        rating: '8.1',
      });
    });
    await flush();

    // Explore now appears beside Save and triggers InfoStoryModal.
    const exploreBtn = tree.root.findByProps({accessibilityLabel: 'Explore'});
    expect(exploreBtn).toBeTruthy();
    act(() => exploreBtn.props.onPress());
    expect(onOpenStory).toHaveBeenCalledTimes(1);

    act(() => tree.unmount());
    client.clear();
  });

  it('falls back to Cinemeta for Explore story data when no proxy or TMDB key is configured', async () => {
    mockAxiosGet.mockImplementation((url: string) => {
      if (url.includes('v3-cinemeta.strem.io/meta/series/tt7441658.json')) {
        return Promise.resolve({
          data: {
            meta: {
              imdb_id: 'tt7441658',
              type: 'series',
              name: 'Black Clover',
              description: 'Asta and Yuno Story',
              poster: 'https://imdb.test/poster.jpg',
              background: 'https://imdb.test/bg.jpg',
              imdbRating: '8.2',
              runtime: '25 min',
              releaseInfo: '2017–2026',
              country: 'Japan',
              awards: '3 nominations total',
              genres: ['Animation', 'Action'],
              director: ['Tatsuya Yoshihara'],
              cast: ['Gakuto Kajiwara', 'Dallas Reid', 'Jill Harris'],
              trailerStreams: [{title: 'Main Trailer', ytId: 'QwNWY6z93O4'}],
              videos: [
                {season: 1, episode: 1, thumbnail: 'https://ep.test/s1e1.jpg'},
                {season: 1, episode: 2},
                {season: 2, episode: 1, thumbnail: 'https://ep.test/s2e1.jpg'},
              ],
            },
          },
        });
      }
      return Promise.resolve({data: null});
    });

    const story = await fetchStoryData({imdbId: 'tt7441658', type: 'series'});
    expect(story.title).toBe('Black Clover');
    expect(story.mediaType).toBe('tv');
    expect(story.rating).toBe(8.2);
    expect(story.runtime).toBe(25);
    expect(story.trailers).toEqual([
      {id: 'tt7441658-yt-0-QwNWY6z93O4', name: 'Main Trailer', youtubeKey: 'QwNWY6z93O4'},
    ]);
    expect(story.cast.map(c => c.name)).toEqual([
      'Gakuto Kajiwara',
      'Dallas Reid',
      'Jill Harris',
    ]);
    expect(story.totalSeasons).toBe(2);
    expect(story.totalEpisodes).toBe(3);
    expect(story.collectionTitle).toBe('Seasons');
    expect(story.collectionItems).toHaveLength(2);
  });

  it('renders CastPage monogram roster without stretching odd cast cards when portraits are absent', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <CastPage
          data={{
            id: 'tt0118880',
            mediaType: 'movie',
            title: 'Test Movie',
            backdropPaths: [],
            genres: [],
            cast: [
              {id: 'c1', name: 'Chris Pratt'},
              {id: 'c2', name: 'Linda Cardellini'},
              {id: 'c3', name: 'Jude Hill'},
            ],
            creators: [],
            companies: [],
            countries: [],
            networks: [],
            keywords: [],
            collectionItems: [],
          }}
        />,
      );
    });
    const textValues = tree.root
      .findAll(node => typeof node.props?.children === 'string')
      .map(node => node.props.children);
    expect(textValues).toContain('CP');
    expect(textValues).toContain('LC');
    expect(textValues).toContain('JH');
    expect(textValues).toContain('Chris Pratt');
    expect(textValues).toContain('Jude Hill');
    act(() => tree.unmount());
  });
});
