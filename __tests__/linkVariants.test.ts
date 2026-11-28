import {
  analyzeLinkVariants,
  filterLinkVariants,
  findMatchingLinkIndex,
  findMatchingLinkVariant,
  VARIANT_FILTER_ALL,
  VARIANT_FILTER_OTHER,
} from '../src/lib/utils/linkVariants';
import type {Link} from '../src/lib/providers/types';

describe('linkVariants', () => {
  it('extracts multi-dimensional season, language, and quality variants without losing entries', () => {
    const links: Link[] = [
      {title: 'Season 1 - Hindi - 1080p', episodesLink: '/s1-hi-1080'},
      {title: 'Season 1 - Hindi - 720p', episodesLink: '/s1-hi-720'},
      {title: 'Season 1 - English - 1080p', episodesLink: '/s1-en-1080'},
      {title: 'Season 2 - English - 1080p', episodesLink: '/s2-en-1080'},
    ];

    const analysis = analyzeLinkVariants(links);
    expect(analysis.entries).toHaveLength(4);
    expect(analysis.seasons).toEqual(['Season 1', 'Season 2']);
    expect(analysis.languages).toEqual(['Hindi', 'English']);
    expect(analysis.qualities).toEqual(['1080p', '720p']);
    expect(analysis.hasStructuredVariants).toBe(true);

    const matched = findMatchingLinkVariant(analysis, {
      season: 'Season 1',
      language: 'English',
      quality: '1080p',
    });
    expect(matched?.episodesLink).toBe('/s1-en-1080');

    const fallback = findMatchingLinkVariant(analysis, {
      season: 'Season 2',
      language: 'Hindi',
      quality: '720p',
    });
    expect(fallback?.episodesLink).toBe('/s2-en-1080');
  });

  it('uses explicit quality field when present on provider link entries', () => {
    const links: Link[] = [
      {title: 'Movie Link', quality: '2160', directLinks: []},
      {title: 'Movie Link', quality: '1080', directLinks: []},
    ];

    const analysis = analyzeLinkVariants(links);
    expect(analysis.qualities).toEqual(['4K UHD', '1080p']);
    expect(analysis.hasMultipleQualities).toBe(true);
    expect(analysis.hasMultipleSeasons).toBe(false);
  });

  it('preserves all audio languages, subtitle tags, and multiple servers sharing identical language and quality', () => {
    const links: Link[] = [
      {title: 'Movie [Original Audio + Subtitles] 1080p - Server 1', episodesLink: '/orig-1080-1'},
      {title: 'Movie [Original Audio + Subtitles] 1080p - Server 2', episodesLink: '/orig-1080-2'},
      {title: 'Movie [Hindi Dub] 1080p [HubCloud]', episodesLink: '/hi-1080-a'},
      {title: 'Movie [Hindi Dub] 1080p [GDFlix]', episodesLink: '/hi-1080-b'},
      {title: 'Movie [Hindi Dub] 720p', episodesLink: '/hi-720'},
      {title: 'Movie [English Dub] 4K UHD HEVC', episodesLink: '/en-4k'},
      {title: 'Backup Mirror', episodesLink: '/backup'},
    ];

    const analysis = analyzeLinkVariants(links);
    expect(analysis.entries).toHaveLength(7);
    expect(analysis.languages).toEqual([
      'Original Audio',
      'Subtitles',
      'Hindi Dub',
      'English Dub',
    ]);
    expect(analysis.hasUnlabeledLanguages).toBe(true);

    const allEntries = filterLinkVariants(analysis, {
      season: VARIANT_FILTER_ALL,
      language: VARIANT_FILTER_ALL,
      quality: VARIANT_FILTER_ALL,
    });
    expect(allEntries).toHaveLength(7);

    const hindiAll = filterLinkVariants(analysis, {language: 'Hindi Dub'});
    expect(hindiAll.map(e => e.link.episodesLink)).toEqual([
      '/hi-1080-a',
      '/hi-1080-b',
      '/hi-720',
    ]);

    const hindi1080 = filterLinkVariants(analysis, {
      language: 'Hindi Dub',
      quality: '1080p',
    });
    expect(hindi1080.map(e => e.link.episodesLink)).toEqual([
      '/hi-1080-a',
      '/hi-1080-b',
    ]);

    const unlabeled = filterLinkVariants(analysis, {
      language: VARIANT_FILTER_OTHER,
    });
    expect(unlabeled.map(e => e.link.episodesLink)).toEqual(['/backup']);
  });

  it('distinguishes identical-title entries by endpoint when locating the active link index', () => {
    const first: Link = {title: 'Hindi Dub 1080p', episodesLink: '/mirror-1'};
    const second: Link = {title: 'Hindi Dub 1080p', episodesLink: '/mirror-2'};
    const links = [first, second];

    expect(findMatchingLinkIndex(links, {...second})).toBe(1);
    expect(findMatchingLinkIndex(links, first)).toBe(0);
  });
});
