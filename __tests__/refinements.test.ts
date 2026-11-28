jest.mock('expo/virtual/env', () => ({env: process.env}), {virtual: true});

import {
  scoreRecommendationCandidate,
  normalizeTitleKey,
} from '../src/lib/hooks/useRecommendations';
import {
  AAK_DARK_SURFACES,
  AAK_LIGHT_SURFACES,
  resolveAmbientAtmosphere,
} from '../src/theme/tokens';

jest.mock('../src/lib/storage', () => ({
  settingsStorage: {
    getTmdbApiKey: () => '',
    getTmdbApiKeyRevision: () => 0,
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {extra: {}}},
}));

describe('Ambient Theme Atmospheres', () => {
  it('uses warm champagne cream in light mode and deep obsidian-slate in dark mode', () => {
    expect(AAK_LIGHT_SURFACES.canvas).toBe('#EFE9DF');
    expect(AAK_LIGHT_SURFACES.canvas).not.toBe('#FFFFFF');
    expect(AAK_DARK_SURFACES.canvas).toBe('#0F131C');
    expect(AAK_DARK_SURFACES.canvas).not.toBe('#000000');
  });

  it('produces artwork-influenced multi-stop ambient washes', () => {
    const light = resolveAmbientAtmosphere('light', '#C67A3C', '#3E82F7');
    const dark = resolveAmbientAtmosphere('dark', '#C67A3C', '#E04D4D');
    expect(light.base).toBe(AAK_LIGHT_SURFACES.canvas);
    expect(dark.base).toBe(AAK_DARK_SURFACES.canvas);
    expect(light.primaryGlow).not.toBe(dark.primaryGlow);
    expect(light.secondaryGlow).toBeTruthy();
    expect(light.accentGlow).toBeTruthy();
  });
});

describe('Details Recommendation Relevance Scorer', () => {
  const seed = {
    titleKey: normalizeTitleKey('Blade Runner 2049'),
    imdbId: 'tt1856101',
    genres: new Set(['sci-fi', 'thriller', 'mystery']),
    cast: new Set(['ryan gosling', 'harrison ford', 'ana de armas']),
    directors: new Set(['denis villeneuve']),
    year: 2017,
  };

  it('excludes the seed title itself by IMDb ID or normalized title', () => {
    expect(
      scoreRecommendationCandidate(
        {
          id: 'tt1856101',
          imdbId: 'tt1856101',
          title: 'Blade Runner 2049',
          genres: ['Sci-Fi', 'Thriller'],
        },
        seed,
      ),
    ).toBeNull();
  });

  it('ranks multi-signal genre + director matches higher than weak single-genre candidates', () => {
    const strong = scoreRecommendationCandidate(
      {
        id: 'tt0460649',
        title: 'Arrival',
        genres: ['Sci-Fi', 'Mystery', 'Thriller'],
        director: ['Denis Villeneuve'],
        year: '2016',
        rating: 7.9,
      },
      seed,
    );
    const moderate = scoreRecommendationCandidate(
      {
        id: 'tt0000002',
        title: 'Random Sci-Fi Pick',
        genres: ['Sci-Fi'],
        year: '1988',
        rating: 6.4,
      },
      seed,
    );
    expect(strong).not.toBeNull();
    expect(moderate).not.toBeNull();
    expect(strong!.score).toBeGreaterThan(moderate!.score);
    expect(strong!.matchReason).toContain('Sci-Fi');
  });

  it('rejects unrelated titles instead of falling back to Trending noise', () => {
    const unrelated = scoreRecommendationCandidate(
      {
        id: 'tt9999999',
        title: 'Generic Romance Comedy',
        genres: ['Comedy', 'Romance'],
        cast: ['Someone Else'],
        year: '2024',
        rating: 8.5,
      },
      seed,
    );
    expect(unrelated).toBeNull();
  });
});
