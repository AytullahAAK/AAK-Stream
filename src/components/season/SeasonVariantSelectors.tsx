import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BackHandler,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import type {Link} from '../../lib/providers/types';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import {
  analyzeLinkVariants,
  filterLinkVariants,
  findMatchingLinkIndex,
  type ParsedLinkVariant,
  VARIANT_FILTER_ALL,
  VARIANT_FILTER_OTHER,
} from '../../lib/utils/linkVariants';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import {TVFocusable, TVFocusGuide} from '../tv';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from '../ui/LiquidGlassBackdrop';
import AppText from '../ui/Text';

interface SeasonVariantSelectorsProps {
  linkList: Link[];
  activeSeason: Link;
  onSelectSeason: (next: Link) => void;
  type?: string;
}

const MetadataTag = ({
  icon,
  label,
  highlighted = false,
}: {
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  highlighted?: boolean;
}) => {
  const colors = useM3Colors();

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: highlighted
          ? colors.primaryContainer
          : colors.surfaceContainerHigh,
        borderColor: highlighted ? colors.primary : colors.outlineVariant,
        borderRadius: 10,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 4,
      }}>
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={13}
          color={highlighted ? colors.onPrimaryContainer : colors.primary}
        />
      ) : null}
      <AppText
        role="labelSmall"
        numberOfLines={1}
        style={{
          color: highlighted
            ? colors.onPrimaryContainer
            : colors.onSurfaceVariant,
          fontWeight: '600',
        }}>
        {label}
      </AppText>
    </View>
  );
};

const FilterPill = ({
  label,
  count,
  selected,
  onPress,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
}) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();

  return (
    <TVFocusable
      accessibilityRole="button"
      accessibilityState={{selected}}
      accessibilityLabel={
        typeof count === 'number' ? `${label} (${count})` : label
      }
      borderRadius={14}
      focusScale={1.03}
      focusBorderColor={focusBorderColor}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: selected
          ? colors.primary
          : colors.surfaceContainerHigh,
        borderColor: selected ? colors.primary : colors.outlineVariant,
        borderRadius: 14,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}>
      <AppText
        role="labelMediumEmphasized"
        numberOfLines={1}
        style={{
          color: selected ? colors.onPrimary : colors.onSurface,
        }}>
        {label}
      </AppText>
      {typeof count === 'number' ? (
        <AppText
          role="labelSmall"
          style={{
            color: selected ? colors.onPrimary : colors.onSurfaceVariant,
            opacity: selected ? 0.88 : 0.9,
          }}>
          {count}
        </AppText>
      ) : null}
    </TVFocusable>
  );
};

const SourceOptionCard = React.memo(
  ({
    entry,
    selected,
    onSelect,
  }: {
    entry: ParsedLinkVariant;
    selected: boolean;
    onSelect: (entry: ParsedLinkVariant) => void;
  }) => {
    const colors = useM3Colors();
    const focusBorderColor = useTVFocusBorderColor();

    const titleText = entry.link.title?.trim() || `Source ${entry.index + 1}`;
    const directCount = Array.isArray(entry.link.directLinks)
      ? entry.link.directLinks.length
      : 0;

    return (
      <TVFocusable
        testID={`source-option-${entry.index}`}
        hasTVPreferredFocus={isTV && selected}
        accessibilityRole="button"
        accessibilityState={{selected}}
        accessibilityLabel={titleText}
        borderRadius={18}
        focusScale={1.02}
        focusBorderColor={focusBorderColor}
        onPress={() => onSelect(entry)}
        focusedStyle={{
          backgroundColor: colors.surfaceContainerHighest,
        }}
        style={{
          backgroundColor: selected
            ? colors.secondaryContainer
            : colors.surfaceContainerLow,
          borderColor: selected ? colors.primary : colors.outlineVariant,
          borderRadius: 18,
          borderWidth: selected ? 1.5 : 1,
          marginBottom: 10,
          paddingHorizontal: 14,
          paddingVertical: 13,
        }}>
        <View
          style={{
            alignItems: 'flex-start',
            flexDirection: 'row',
            gap: 12,
          }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: selected
                ? colors.primary
                : colors.surfaceContainerHigh,
              borderColor: selected ? colors.primary : colors.outlineVariant,
              borderRadius: 10,
              borderWidth: 1,
              justifyContent: 'center',
              marginTop: 1,
              minWidth: 32,
              paddingHorizontal: 7,
              paddingVertical: 4,
            }}>
            <AppText
              role="labelSmall"
              style={{
                color: selected ? colors.onPrimary : colors.onSurfaceVariant,
                fontWeight: '700',
              }}>
              #{entry.index + 1}
            </AppText>
          </View>

          <View style={{flex: 1, minWidth: 0}}>
            <AppText
              role="bodyLargeEmphasized"
              style={{
                color: selected
                  ? colors.onSecondaryContainer
                  : colors.onSurface,
                lineHeight: 22,
              }}>
              {titleText}
            </AppText>

            {(entry.season ||
              entry.languages.length > 0 ||
              entry.quality ||
              entry.tags.length > 0 ||
              directCount > 0) && (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 8,
                }}>
                {entry.season ? (
                  <MetadataTag icon="playlist-play" label={entry.season} />
                ) : null}
                {entry.languages.map(lang => (
                  <MetadataTag key={lang} icon="translate" label={lang} />
                ))}
                {entry.quality ? (
                  <MetadataTag
                    icon="high-definition-box"
                    label={entry.quality}
                    highlighted={selected}
                  />
                ) : null}
                {entry.tags.map(tag => (
                  <MetadataTag key={tag} label={tag} />
                ))}
                {directCount > 1 ? (
                  <MetadataTag
                    icon="server"
                    label={`${directCount} links`}
                  />
                ) : null}
              </View>
            )}
          </View>

          {selected ? (
            <MaterialCommunityIcons
              name="check-circle"
              size={22}
              color={colors.primary}
              style={{marginTop: 2}}
            />
          ) : null}
        </View>
      </TVFocusable>
    );
  },
);

export const SeasonVariantSelectors: React.FC<SeasonVariantSelectorsProps> = ({
  linkList,
  activeSeason,
  onSelectSeason,
  type,
}) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [seasonFilter, setSeasonFilter] = useState<string>(VARIANT_FILTER_ALL);
  const [languageFilter, setLanguageFilter] =
    useState<string>(VARIANT_FILTER_ALL);
  const [qualityFilter, setQualityFilter] =
    useState<string>(VARIANT_FILTER_ALL);

  const analysis = useMemo(() => analyzeLinkVariants(linkList), [linkList]);

  const activeIndex = useMemo(() => {
    const matched = findMatchingLinkIndex(linkList, activeSeason);
    return matched >= 0 ? matched : 0;
  }, [linkList, activeSeason]);

  const activeEntry = analysis.entries[activeIndex] ?? analysis.entries[0];

  const hasActiveFilters =
    seasonFilter !== VARIANT_FILTER_ALL ||
    languageFilter !== VARIANT_FILTER_ALL ||
    qualityFilter !== VARIANT_FILTER_ALL ||
    searchQuery.trim().length > 0;

  const resetFilters = useCallback(() => {
    setSeasonFilter(VARIANT_FILTER_ALL);
    setLanguageFilter(VARIANT_FILTER_ALL);
    setQualityFilter(VARIANT_FILTER_ALL);
    setSearchQuery('');
  }, []);

  const closeModal = useCallback(() => {
    setModalVisible(false);
  }, []);

  const openModal = useCallback(() => {
    resetFilters();
    setModalVisible(true);
  }, [resetFilters]);

  useEffect(() => {
    if (!modalVisible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeModal();
      return true;
    });
    return () => sub.remove();
  }, [closeModal, modalVisible]);

  // Compute additive counts without dropping any provider entry.
  const seasonCounts = useMemo(() => {
    const map = new Map<string, number>();
    let otherCount = 0;
    for (const entry of analysis.entries) {
      if (entry.season) {
        map.set(entry.season, (map.get(entry.season) || 0) + 1);
      } else {
        otherCount += 1;
      }
    }
    return {map, otherCount};
  }, [analysis.entries]);

  const languageCounts = useMemo(() => {
    const scoped = filterLinkVariants(analysis, {season: seasonFilter});
    const map = new Map<string, number>();
    let otherCount = 0;
    for (const entry of scoped) {
      if (entry.languages.length === 0) {
        otherCount += 1;
        continue;
      }
      for (const lang of entry.languages) {
        map.set(lang, (map.get(lang) || 0) + 1);
      }
    }
    return {total: scoped.length, map, otherCount};
  }, [analysis, seasonFilter]);

  const qualityCounts = useMemo(() => {
    const scoped = filterLinkVariants(analysis, {
      season: seasonFilter,
      language: languageFilter,
    });
    const map = new Map<string, number>();
    let otherCount = 0;
    for (const entry of scoped) {
      if (!entry.quality) {
        otherCount += 1;
        continue;
      }
      map.set(entry.quality, (map.get(entry.quality) || 0) + 1);
    }
    return {total: scoped.length, map, otherCount};
  }, [analysis, seasonFilter, languageFilter]);

  const filteredEntries = useMemo(
    () =>
      filterLinkVariants(analysis, {
        season: seasonFilter,
        language: languageFilter,
        quality: qualityFilter,
        searchQuery,
      }),
    [analysis, seasonFilter, languageFilter, qualityFilter, searchQuery],
  );

  const handleSelectEntry = useCallback(
    (entry: ParsedLinkVariant) => {
      onSelectSeason(entry.link);
      setModalVisible(false);
    },
    [onSelectSeason],
  );

  const handleSelectSeasonFilter = useCallback(
    (nextSeason: string) => {
      setSeasonFilter(nextSeason);
      if (nextSeason === VARIANT_FILTER_ALL) return;
      const inSeason = filterLinkVariants(analysis, {season: nextSeason});
      if (
        languageFilter !== VARIANT_FILTER_ALL &&
        !inSeason.some(e =>
          languageFilter === VARIANT_FILTER_OTHER
            ? e.languages.length === 0
            : e.languages.includes(languageFilter),
        )
      ) {
        setLanguageFilter(VARIANT_FILTER_ALL);
        setQualityFilter(VARIANT_FILTER_ALL);
        return;
      }
      if (
        qualityFilter !== VARIANT_FILTER_ALL &&
        !filterLinkVariants(analysis, {
          season: nextSeason,
          language: languageFilter,
        }).some(e =>
          qualityFilter === VARIANT_FILTER_OTHER
            ? !e.quality
            : e.quality === qualityFilter,
        )
      ) {
        setQualityFilter(VARIANT_FILTER_ALL);
      }
    },
    [analysis, languageFilter, qualityFilter],
  );

  const handleSelectLanguageFilter = useCallback(
    (nextLanguage: string) => {
      setLanguageFilter(nextLanguage);
      if (nextLanguage === VARIANT_FILTER_ALL || qualityFilter === VARIANT_FILTER_ALL) {
        return;
      }
      const inLang = filterLinkVariants(analysis, {
        season: seasonFilter,
        language: nextLanguage,
      });
      if (
        !inLang.some(e =>
          qualityFilter === VARIANT_FILTER_OTHER
            ? !e.quality
            : e.quality === qualityFilter,
        )
      ) {
        setQualityFilter(VARIANT_FILTER_ALL);
      }
    },
    [analysis, qualityFilter, seasonFilter],
  );

  const renderSourceOption = useCallback(
    ({item}: {item: ParsedLinkVariant}) => (
      <SourceOptionCard
        entry={item}
        selected={item.index === activeIndex}
        onSelect={handleSelectEntry}
      />
    ),
    [activeIndex, handleSelectEntry],
  );

  const showSeasonFilterRow =
    analysis.seasons.length > 1 ||
    (analysis.seasons.length === 1 && analysis.hasUnlabeledSeasons);
  const showLanguageFilterRow =
    analysis.languages.length > 1 ||
    (analysis.languages.length === 1 && analysis.hasUnlabeledLanguages);
  const showQualityFilterRow =
    analysis.qualities.length > 1 ||
    (analysis.qualities.length === 1 && analysis.hasUnlabeledQualities);

  if (!activeEntry || linkList.length === 0) {
    return null;
  }

  const activeTitle = activeEntry.link.title?.trim() || 'Default source';
  const hasMetadata =
    Boolean(activeEntry.season) ||
    activeEntry.languages.length > 0 ||
    Boolean(activeEntry.quality) ||
    activeEntry.tags.length > 0 ||
    (activeTitle.toLowerCase() !== 'default' && activeTitle.length > 0);

  if (linkList.length <= 1 && !hasMetadata) {
    return null;
  }

  const sectionLabel = analysis.hasMultipleSeasons
    ? 'Season & Source'
    : type === 'movie'
      ? 'Audio, Quality & Source'
      : 'Source & Version';
  const canSwitch = linkList.length > 1;

  return (
    <>
      <TVFocusable
        testID="source-selector-trigger"
        disabled={!canSwitch}
        accessibilityRole="button"
        accessibilityLabel={`${sectionLabel}: ${activeTitle}. ${linkList.length} available`}
        accessibilityState={{expanded: modalVisible, disabled: !canSwitch}}
        borderRadius={20}
        focusScale={1.015}
        focusBorderColor={focusBorderColor}
        onPress={canSwitch ? openModal : undefined}
        style={{
          backgroundColor: 'transparent',
          borderColor: getLiquidGlassBorderColor(getThemeFromColors(colors).isDark),
          borderRadius: 20,
          borderWidth: StyleSheet.hairlineWidth,
          gap: 10,
          marginBottom: 12,
          overflow: 'hidden',
          padding: 14,
        }}>
        <LiquidGlassBackdrop
          variant="card"
          isDark={getThemeFromColors(colors).isDark}
          topRimInset={14}
        />
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <View style={{alignItems: 'center', flexDirection: 'row', gap: 7, flex: 1}}>
            <MaterialCommunityIcons
              name={analysis.hasMultipleSeasons ? 'layers-triple-outline' : 'tune-variant'}
              size={18}
              color={colors.primary}
            />
            <AppText
              role="labelMediumEmphasized"
              style={{
                color: colors.onSurfaceVariant,
                letterSpacing: 0.7,
                textTransform: 'uppercase',
              }}>
              {sectionLabel}
            </AppText>
          </View>

          {canSwitch ? (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: colors.secondaryContainer,
                borderColor: colors.outlineVariant,
                borderRadius: 999,
                borderWidth: 1,
                flexDirection: 'row',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}>
              <AppText
                role="labelSmall"
                style={{
                  color: colors.onSecondaryContainer,
                  fontWeight: '700',
                }}>
                {`${activeIndex + 1}/${linkList.length} sources`}
              </AppText>
              <MaterialCommunityIcons
                name="chevron-down"
                size={16}
                color={colors.onSecondaryContainer}
              />
            </View>
          ) : null}
        </View>

        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <AppText
            role="titleMediumEmphasized"
            numberOfLines={3}
            style={{
              color: colors.onSurface,
              flex: 1,
              lineHeight: 22,
            }}>
            {activeTitle}
          </AppText>
        </View>

        {(activeEntry.season ||
          activeEntry.languages.length > 0 ||
          activeEntry.quality ||
          activeEntry.tags.length > 0 ||
          canSwitch) && (
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 6,
            }}>
            {activeEntry.season ? (
              <MetadataTag icon="playlist-play" label={activeEntry.season} />
            ) : null}
            {activeEntry.languages.map(lang => (
              <MetadataTag key={lang} icon="translate" label={lang} />
            ))}
            {activeEntry.quality ? (
              <MetadataTag
                icon="high-definition-box"
                label={activeEntry.quality}
                highlighted
              />
            ) : null}
            {activeEntry.tags.map(tag => (
              <MetadataTag key={tag} label={tag} />
            ))}
            {canSwitch &&
            analysis.languages.length > 0 &&
            activeEntry.languages.length === 0 ? (
              <MetadataTag
                icon="translate"
                label={`${analysis.languages.length} audio options`}
              />
            ) : null}
            {canSwitch &&
            analysis.qualities.length > 0 &&
            !activeEntry.quality ? (
              <MetadataTag
                icon="high-definition-box"
                label={`${analysis.qualities.length} qualities`}
              />
            ) : null}
          </View>
        )}
      </TVFocusable>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={closeModal}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: 'rgba(0, 0, 0, 0.48)',
            flex: 1,
            justifyContent: 'center',
            paddingHorizontal: isTV ? 36 : 16,
            paddingVertical: isTV ? 32 : 28,
          }}>
          <Pressable
            accessibilityLabel="Dismiss source selector"
            style={StyleSheet.absoluteFill}
            onPress={closeModal}
          />
          <TVFocusGuide
            autoFocus
            trapFocusUp
            trapFocusDown
            trapFocusLeft
            trapFocusRight
            style={{
              backgroundColor: 'transparent',
              borderColor: getLiquidGlassBorderColor(getThemeFromColors(colors).isDark),
              borderRadius: 28,
              borderWidth: StyleSheet.hairlineWidth,
              elevation: 6,
              maxHeight: '88%',
              maxWidth: 580,
              overflow: 'hidden',
              paddingBottom: 14,
              paddingTop: 18,
              width: '100%',
            }}>
            <LiquidGlassBackdrop
              variant="modal"
              isDark={getThemeFromColors(colors).isDark}
              topRimInset={22}
            />
            {/* Modal Header */}
            <View
              style={{
                alignItems: 'flex-start',
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 12,
                paddingHorizontal: 18,
              }}>
              <View style={{flex: 1, minWidth: 0}}>
                <AppText
                  role="titleLargeEmphasized"
                  style={{color: colors.onSurface}}>
                  {analysis.hasMultipleSeasons
                    ? 'Select Season & Source'
                    : 'Select Source & Quality'}
                </AppText>
                <AppText
                  role="bodySmall"
                  style={{color: colors.onSurfaceVariant, marginTop: 3}}>
                  {hasActiveFilters
                    ? `Showing ${filteredEntries.length} of ${linkList.length} available sources`
                    : `${linkList.length} available sources · All servers preserved`}
                </AppText>
              </View>
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Close source selector"
                borderRadius={20}
                focusScale={1.06}
                focusBorderColor={focusBorderColor}
                onPress={closeModal}
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.surfaceContainerHighest,
                  borderRadius: 20,
                  height: 40,
                  justifyContent: 'center',
                  width: 40,
                }}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color={colors.onSurface}
                />
              </TVFocusable>
            </View>

            {/* Quick Search */}
            {linkList.length >= 6 ? (
              <View style={{marginTop: 12, paddingHorizontal: 18}}>
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: colors.surfaceContainerLow,
                    borderColor: colors.outlineVariant,
                    borderRadius: 14,
                    borderWidth: 1,
                    flexDirection: 'row',
                    minHeight: 44,
                    paddingHorizontal: 12,
                  }}>
                  <MaterialCommunityIcons
                    name="magnify"
                    size={19}
                    color={colors.onSurfaceVariant}
                  />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Filter by audio, subtitle, quality or server"
                    placeholderTextColor={colors.onSurfaceVariant}
                    accessibilityLabel="Search sources"
                    style={{
                      color: colors.onSurface,
                      flex: 1,
                      fontSize: 14,
                      marginLeft: 8,
                      paddingVertical: 8,
                    }}
                  />
                  {searchQuery.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear source search"
                      onPress={() => setSearchQuery('')}>
                      <MaterialCommunityIcons
                        name="close-circle"
                        size={18}
                        color={colors.onSurfaceVariant}
                      />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Optional Non-Destructive Filters */}
            {(showSeasonFilterRow ||
              showLanguageFilterRow ||
              showQualityFilterRow) && (
              <View style={{gap: 10, marginTop: 12, paddingBottom: 6}}>
                {showSeasonFilterRow ? (
                  <View style={{gap: 6}}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: colors.onSurfaceVariant,
                        letterSpacing: 0.7,
                        paddingHorizontal: 18,
                        textTransform: 'uppercase',
                      }}>
                      Season
                    </AppText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{gap: 8, paddingHorizontal: 18}}>
                      <FilterPill
                        label="All"
                        count={linkList.length}
                        selected={seasonFilter === VARIANT_FILTER_ALL}
                        onPress={() => handleSelectSeasonFilter(VARIANT_FILTER_ALL)}
                      />
                      {analysis.seasons.map(seasonLabel => (
                        <FilterPill
                          key={seasonLabel}
                          label={seasonLabel}
                          count={seasonCounts.map.get(seasonLabel) || 0}
                          selected={seasonFilter === seasonLabel}
                          onPress={() => handleSelectSeasonFilter(seasonLabel)}
                        />
                      ))}
                      {analysis.hasUnlabeledSeasons && seasonCounts.otherCount > 0 ? (
                        <FilterPill
                          label="Other"
                          count={seasonCounts.otherCount}
                          selected={seasonFilter === VARIANT_FILTER_OTHER}
                          onPress={() => handleSelectSeasonFilter(VARIANT_FILTER_OTHER)}
                        />
                      ) : null}
                    </ScrollView>
                  </View>
                ) : null}

                {showLanguageFilterRow ? (
                  <View style={{gap: 6}}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: colors.onSurfaceVariant,
                        letterSpacing: 0.7,
                        paddingHorizontal: 18,
                        textTransform: 'uppercase',
                      }}>
                      Audio & Subtitles
                    </AppText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{gap: 8, paddingHorizontal: 18}}>
                      <FilterPill
                        label="All"
                        count={languageCounts.total}
                        selected={languageFilter === VARIANT_FILTER_ALL}
                        onPress={() => handleSelectLanguageFilter(VARIANT_FILTER_ALL)}
                      />
                      {analysis.languages.map(lang => (
                        <FilterPill
                          key={lang}
                          label={lang}
                          count={languageCounts.map.get(lang) || 0}
                          selected={languageFilter === lang}
                          onPress={() => handleSelectLanguageFilter(lang)}
                        />
                      ))}
                      {analysis.hasUnlabeledLanguages &&
                      languageCounts.otherCount > 0 ? (
                        <FilterPill
                          label="Other"
                          count={languageCounts.otherCount}
                          selected={languageFilter === VARIANT_FILTER_OTHER}
                          onPress={() => handleSelectLanguageFilter(VARIANT_FILTER_OTHER)}
                        />
                      ) : null}
                    </ScrollView>
                  </View>
                ) : null}

                {showQualityFilterRow ? (
                  <View style={{gap: 6}}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: colors.onSurfaceVariant,
                        letterSpacing: 0.7,
                        paddingHorizontal: 18,
                        textTransform: 'uppercase',
                      }}>
                      Quality
                    </AppText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{gap: 8, paddingHorizontal: 18}}>
                      <FilterPill
                        label="All"
                        count={qualityCounts.total}
                        selected={qualityFilter === VARIANT_FILTER_ALL}
                        onPress={() => setQualityFilter(VARIANT_FILTER_ALL)}
                      />
                      {analysis.qualities.map(qualityLabel => (
                        <FilterPill
                          key={qualityLabel}
                          label={qualityLabel}
                          count={qualityCounts.map.get(qualityLabel) || 0}
                          selected={qualityFilter === qualityLabel}
                          onPress={() => setQualityFilter(qualityLabel)}
                        />
                      ))}
                      {analysis.hasUnlabeledQualities &&
                      qualityCounts.otherCount > 0 ? (
                        <FilterPill
                          label="Other"
                          count={qualityCounts.otherCount}
                          selected={qualityFilter === VARIANT_FILTER_OTHER}
                          onPress={() => setQualityFilter(VARIANT_FILTER_OTHER)}
                        />
                      ) : null}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            )}

            <View
              style={{
                backgroundColor: colors.outlineVariant,
                height: StyleSheet.hairlineWidth,
                marginTop: 8,
              }}
            />

            {/* Complete Preserved Source List */}
            {filteredEntries.length > 0 ? (
              <FlatList
                data={filteredEntries}
                keyExtractor={item => item.key}
                renderItem={renderSourceOption}
                nestedScrollEnabled
                initialNumToRender={20}
                maxToRenderPerBatch={20}
                style={{flexGrow: 0, flexShrink: 1, marginTop: 12}}
                contentContainerStyle={{
                  paddingBottom: 6,
                  paddingHorizontal: 18,
                }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={true}
              />
            ) : (
              <View
                style={{
                  alignItems: 'center',
                  gap: 10,
                  paddingHorizontal: 24,
                  paddingVertical: 28,
                }}>
                <MaterialCommunityIcons
                  name="filter-off-outline"
                  size={34}
                  color={colors.onSurfaceVariant}
                />
                <AppText
                  role="titleMedium"
                  style={{color: colors.onSurface, textAlign: 'center'}}>
                  No sources match the active filters
                </AppText>
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel="Reset source filters"
                  borderRadius={14}
                  onPress={resetFilters}
                  style={{
                    backgroundColor: colors.primary,
                    borderRadius: 14,
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                  }}>
                  <AppText
                    role="labelLargeEmphasized"
                    style={{color: colors.onPrimary}}>
                    Show all {linkList.length} sources
                  </AppText>
                </TVFocusable>
              </View>
            )}

            {/* Footer */}
            <View
              style={{
                alignItems: 'center',
                borderTopColor: colors.outlineVariant,
                borderTopWidth: StyleSheet.hairlineWidth,
                flexDirection: 'row',
                justifyContent: 'space-between',
                marginTop: 4,
                paddingHorizontal: 18,
                paddingTop: 12,
              }}>
              {hasActiveFilters ? (
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel="Reset filters"
                  borderRadius={12}
                  onPress={resetFilters}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                  }}>
                  <AppText
                    role="labelLargeEmphasized"
                    style={{color: colors.primary}}>
                    Reset filters
                  </AppText>
                </TVFocusable>
              ) : (
                <AppText
                  role="labelMedium"
                  style={{color: colors.onSurfaceVariant}}>
                  {`Active: Source #${activeIndex + 1} of ${linkList.length}`}
                </AppText>
              )}
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Done"
                borderRadius={14}
                focusBorderColor={focusBorderColor}
                onPress={closeModal}
                style={{
                  backgroundColor: colors.secondaryContainer,
                  borderColor: colors.outlineVariant,
                  borderRadius: 14,
                  borderWidth: 1,
                  paddingHorizontal: 18,
                  paddingVertical: 8,
                }}>
                <AppText
                  role="labelLargeEmphasized"
                  style={{color: colors.onSecondaryContainer}}>
                  Close
                </AppText>
              </TVFocusable>
            </View>
          </TVFocusGuide>
        </View>
      </Modal>
    </>
  );
};
