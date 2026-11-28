import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/lib/tv', () => ({isTV: false}));
jest.mock('../src/lib/tv/useTVFocusBorderColor', () => ({
  useTVFocusBorderColor: () => '#FFFFFF',
}));
jest.mock('../src/components/tv', () => {
  const {View} = require('react-native');
  return {TVFocusable: View, TVFocusGuide: View};
});
jest.mock('../src/components/ui/Text', () => {
  const {Text} = require('react-native');
  return {__esModule: true, default: Text};
});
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
    secondaryContainer: '#DFDBD2',
    onSecondaryContainer: '#181A1F',
    onSurface: '#181A1F',
    onSurfaceVariant: '#5D616B',
    outlineVariant: '#D6D2C9',
  }),
}));

import {SeasonVariantSelectors} from '../src/components/season/SeasonVariantSelectors';
import type {Link} from '../src/lib/providers/types';

const multiSourceMovieLinks: Link[] = [
  {
    title: 'Movie (2026) Original Audio + Multi Sub [1080p - Server 1]',
    episodesLink: 'https://provider.test/orig-1080-1',
  },
  {
    title: 'Movie (2026) Original Audio + Subtitles [1080p - Server 2]',
    episodesLink: 'https://provider.test/orig-1080-2',
  },
  {
    title: 'Movie (2026) Hindi Dub [1080p - HubCloud]',
    episodesLink: 'https://provider.test/hi-1080-hc',
  },
  {
    title: 'Movie (2026) Hindi Dub [1080p - GDFlix]',
    episodesLink: 'https://provider.test/hi-1080-gd',
  },
  {
    title: 'Movie (2026) Hindi Dub [720p]',
    episodesLink: 'https://provider.test/hi-720',
  },
  {
    title: 'Movie (2026) English Dub [4K UHD]',
    episodesLink: 'https://provider.test/en-4k',
  },
  {
    title: 'Fallback Direct Mirror',
    episodesLink: 'https://provider.test/fallback',
  },
];

describe('SeasonVariantSelectors popup source selection', () => {
  it('opens popup displaying every provider source including identical language & quality servers', () => {
    const onSelectSeason = jest.fn();
    let tree!: renderer.ReactTestRenderer;

    act(() => {
      tree = renderer.create(
        <SeasonVariantSelectors
          linkList={multiSourceMovieLinks}
          activeSeason={multiSourceMovieLinks[0]}
          onSelectSeason={onSelectSeason}
          type="movie"
        />,
      );
    });

    const trigger = tree.root.findByProps({testID: 'source-selector-trigger'});
    expect(JSON.stringify(tree.toJSON())).toContain('1/7 sources');

    act(() => {
      trigger.props.onPress();
    });

    // All 7 sources must be visible on open — none merged, hidden, or dropped.
    for (let i = 0; i < multiSourceMovieLinks.length; i += 1) {
      expect(
        tree.root.findByProps({testID: `source-option-${i}`}),
      ).toBeTruthy();
    }

    // Filter to Hindi Dub: both 1080p servers + 720p remain accessible.
    const hindiFilter = tree.root.findByProps({
      accessibilityLabel: 'Hindi Dub (3)',
    });
    act(() => {
      hindiFilter.props.onPress();
    });

    expect(
      tree.root.findAllByProps({testID: 'source-option-0'}),
    ).toHaveLength(0);
    expect(tree.root.findByProps({testID: 'source-option-2'})).toBeTruthy();
    expect(tree.root.findByProps({testID: 'source-option-3'})).toBeTruthy();
    expect(tree.root.findByProps({testID: 'source-option-4'})).toBeTruthy();

    // Reset filters brings back all 7 sources.
    act(() => {
      tree.root.findByProps({accessibilityLabel: 'Reset filters'}).props.onPress();
    });
    expect(tree.root.findByProps({testID: 'source-option-0'})).toBeTruthy();
    expect(tree.root.findByProps({testID: 'source-option-6'})).toBeTruthy();

    // Re-filter Hindi Dub and select the second 1080p server.
    act(() => {
      tree.root.findByProps({accessibilityLabel: 'Hindi Dub (3)'}).props.onPress();
    });
    act(() => {
      tree.root.findByProps({testID: 'source-option-3'}).props.onPress();
    });
    expect(onSelectSeason).toHaveBeenCalledTimes(1);
    expect(onSelectSeason).toHaveBeenCalledWith(multiSourceMovieLinks[3]);

    act(() => tree.unmount());
  });
});
