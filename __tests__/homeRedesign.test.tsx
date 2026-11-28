import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: jest.fn()}),
  NavigationContext: require('react').createContext(undefined),
}));
jest.mock('../src/lib/tv/constants', () => ({isTV: false}));
jest.mock('../src/lib/tv/useTVFocusBorderColor', () => ({
  useTVFocusBorderColor: () => '#D99B30',
}));
jest.mock('../src/lib/tv/useTVRemote', () => ({useTVRemote: jest.fn()}));
jest.mock('../src/lib/tv/useTVNavFocusMemory', () => ({
  useSafeIsNavFocused: () => true,
  useTVNavFocusMemory: () => ({
    preferredFocus: false,
    onFocus: jest.fn(),
    onBlur: jest.fn(),
  }),
}));
jest.mock('../src/theme/M3PaletteContext', () => ({
  useM3Colors: () => ({
    background: '#F1EFEA',
    surface: '#EDEAE3',
    surfaceContainer: '#F4F1EB',
    surfaceContainerLow: '#FAF8F4',
    surfaceContainerHigh: '#EAE6DE',
    surfaceContainerHighest: '#E0DBD1',
    primary: '#181A1F',
    onPrimary: '#F7F5F0',
    primaryContainer: '#E0DBD1',
    onPrimaryContainer: '#181A1F',
    onBackground: '#181A1F',
    onSurface: '#181A1F',
    onSurfaceVariant: '#5D616B',
    outline: '#8D9099',
    outlineVariant: '#D6D2C9',
  }),
}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-reanimated', () => {
  const {View, Image} = require('react-native');
  return {
    __esModule: true,
    default: {View, Image},
    FadeIn: {duration: () => ({})},
    FadeInDown: {delay: () => ({springify: () => ({damping: () => ({stiffness: () => ({})})})})},
    useSharedValue: (v: number) => ({value: v, get: () => v, set: jest.fn()}),
    useAnimatedStyle: () => ({}),
    withSpring: (v: number) => v,
    runOnJS: (fn: any) => fn,
  };
});
jest.mock('../src/components/tv', () => {
  const ReactRuntime = require('react');
  const {Pressable, View} = require('react-native');
  return {
    TVFocusGuide: View,
    TVFocusable: ({children, ...props}: any) =>
      ReactRuntime.createElement(
        Pressable,
        props,
        typeof children === 'function' ? children({focused: false}) : children,
      ),
  };
});
jest.mock('expo-blur', () => ({BlurView: ({children}: any) => children}));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('@expo/vector-icons/MaterialIcons', () => 'MaterialIcon');
jest.mock('../src/components/Skeleton', () => 'Skeleton');
jest.mock('../src/components/ui/Text', () => require('react-native').Text);
jest.mock('react-native-haptic-feedback', () => ({
  __esModule: true,
  default: {trigger: jest.fn()},
  HapticFeedbackTypes: {
    effectTick: 'effectTick',
    effectClick: 'effectClick',
    impactMedium: 'impactMedium',
    effectHeavyClick: 'effectHeavyClick',
  },
}));
jest.mock('../src/lib/storage/StorageService', () => ({
  createZustandStorage: () => ({
    getItem: () => null,
    setItem: jest.fn(),
    removeItem: jest.fn(),
  }),
  mainStorage: {
    getArray: () => [],
    getBool: () => false,
    getNumber: () => undefined,
    getObject: () => undefined,
    getString: () => undefined,
  },
}));
jest.mock('../src/lib/storage', () => ({
  mainStorage: {
    getArray: () => [],
  },
  settingsStorage: {
    isHapticFeedbackEnabled: () => false,
    isAlwaysCastMode: () => false,
  },
  watchProgressStorage: {
    getProgress: () => undefined,
  },
}));
jest.mock('../src/lib/zustand/contentStore', () => ({
  __esModule: true,
  default: (select: any) => select({provider: {value: 'provA'}}),
}));
jest.mock('../src/lib/zustand/navigationPreferencesStore', () => ({
  __esModule: true,
  default: (select: any) =>
    select({holdPreviewEnabled: false, holdPreviewOnlyWhileHolding: false}),
}));
jest.mock('../src/lib/zustand/titlePreviewStore', () => ({
  __esModule: true,
  default: (select: any) => select({activePreview: undefined}),
}));
jest.mock('../src/lib/hooks/useImageAccent', () => ({
  useImageAccent: (_uri: string | undefined, fallback: string) => fallback,
}));
jest.mock('../src/lib/player/offlineContinueWatching', () => ({
  resolveContinueWatchingOfflinePlayback: jest.fn(async () => null),
}));
jest.mock('../src/lib/zustand/downloadsStore', () => ({
  __esModule: true,
  default: {getState: () => ({downloads: []})},
}));
jest.mock('../src/lib/zustand/localContentStore', () => ({
  __esModule: true,
  default: (select: any) => select({titles: []}),
}));
jest.mock('../src/lib/zustand/appDialogStore', () => ({
  showAppDialog: jest.fn(),
}));
jest.mock('../src/lib/localContent/library', () => ({
  localContentId: () => undefined,
  localContentInfo: () => ({}),
  localContentLink: (id: string) => `local://${id}`,
}));
jest.mock('../src/lib/localContent/playback', () => ({
  getLocalContinueWatching: () => null,
}));
jest.mock('react-native-gesture-handler', () => {
  const ReactRuntime = require('react');
  const {View} = require('react-native');
  return {
    FlatList: ReactRuntime.forwardRef((props: any, _ref: any) =>
      ReactRuntime.createElement(
        View,
        props,
        props.data.map((item: any, index: number) =>
          ReactRuntime.createElement(
            ReactRuntime.Fragment,
            {key: props.keyExtractor(item, index)},
            props.renderItem({item, index}),
          ),
        ),
      ),
    ),
  };
});

import {resolveSectionPresentation} from '../src/lib/home/sectionPresentation';
import Slider from '../src/components/Slider';
import ContinueWatching from '../src/components/ContinueWatching';
import useContinueWatchingStore from '../src/lib/zustand/continueWatchingStore';

describe('Home Page section presentations & Continue Watching redesign', () => {
  beforeEach(() => {
    useContinueWatchingStore.setState({items: []});
  });

  it('assigns distinct visual modes across provider catalogs without hiding arbitrary sections', () => {
    const trending = resolveSectionPresentation({
      title: 'Trending Now',
      filter: '/trending',
      rowIndex: 0,
    });
    const series = resolveSectionPresentation({
      title: 'TV Shows',
      filter: '/series',
      rowIndex: 1,
    });
    const anime = resolveSectionPresentation({
      title: 'Anime',
      filter: '/anime',
      rowIndex: 2,
    });
    const movies = resolveSectionPresentation({
      title: '4K Movies',
      filter: '/movies',
      rowIndex: 3,
    });
    const genres = resolveSectionPresentation({
      title: 'Action & Sci-Fi',
      filter: '/genre/action',
      rowIndex: 4,
    });
    const wide = resolveSectionPresentation({
      title: 'YouTube Uploads',
      filter: '/uploads',
      posts: [{title: 'Clip', link: '/clip', image: 'a.jpg', aspectRatio: 16 / 9}],
      rowIndex: 1,
    });
    const arbitraryA = resolveSectionPresentation({
      title: 'Provider Vault Alpha',
      filter: '/vault-a',
      rowIndex: 1,
    });
    const arbitraryB = resolveSectionPresentation({
      title: 'Provider Vault Beta',
      filter: '/vault-b',
      rowIndex: 2,
    });

    expect(trending.mode).toBe('spotlightRanked');
    expect(trending.showRank).toBe(true);
    expect(series.mode).toBe('framedSeries');
    expect(series.cardVariant).toBe('framed');
    expect(anime.mode).toBe('animeSculpted');
    expect(anime.cardVariant).toBe('sculpted');
    expect(movies.mode).toBe('cinemaPoster');
    expect(genres.mode).toBe('collectionStrip');
    expect(wide.mode).toBe('landscapeTheater');
    expect(wide.cardVariant).toBe('landscape');
    expect(arbitraryA.mode).not.toBe(arbitraryB.mode);
  });

  it('renders editorial section kickers and ranked badges for Trending Slider rows', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <Slider
          isLoading={false}
          title="Trending"
          filter="/trending"
          rowIndex={0}
          providerValue="provA"
          posts={[
            {title: 'First Pick', link: '/1', image: 'https://img.test/1.jpg'},
            {title: 'Second Pick', link: '/2', image: 'https://img.test/2.jpg'},
          ]}
        />,
      );
    });

    const texts = tree.root
      .findAll(n => typeof n.props?.children === 'string')
      .map(n => n.props.children);
    expect(texts).toContain('TOP PICKS');
    expect(texts).toContain('Trending');
    expect(texts).toContain('01');
    expect(texts).toContain('02');
    expect(texts).toContain('See all');
    act(() => tree.unmount());
  });

  it('renders widescreen Continue Watching cards with remaining time and kicker', () => {
    useContinueWatchingStore.setState({
      items: [
        {
          id: 'show-1',
          title: 'Dune: Prophecy',
          episodeTitle: 'S01 E02',
          episode: {id: 'ep2', title: 'S01 E02', link: '/ep2'},
          type: 'series',
          poster: 'https://img.test/poster.jpg',
          background: 'https://img.test/wide.jpg',
          providerValue: 'provA',
          infoUrl: '/show-1',
          position: 900,
          duration: 3600,
          updatedAt: Date.now(),
        },
      ],
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ContinueWatching />);
    });

    const texts = tree.root
      .findAll(n => typeof n.props?.children === 'string')
      .map(n => n.props.children);
    expect(texts).toContain('UP NEXT · 1');
    expect(texts).toContain('Continue watching');
    expect(texts).toContain('45m left');
    expect(texts).toContain('Dune: Prophecy');
    expect(texts).toContain('S01 E02 · 45m left');
    act(() => tree.unmount());
  });
});
