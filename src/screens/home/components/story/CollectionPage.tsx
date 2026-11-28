import React, { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../../../../components/ui/Text';
import { useM3Colors } from '../../../../theme/M3PaletteContext';
import type {
  TmdbStoryCollectionItem,
  TmdbStoryData,
  TmdbStoryEpisode,
} from '../../../../lib/hooks/useTmdbStory';
import {
  formatRating,
  formatRuntime,
  getTmdbImage,
  SectionHeading,
} from './storyUtils';

interface CollectionPageProps {
  data: TmdbStoryData;
  onInteract?: () => void;
}

const EpisodeCard = ({ episode }: { episode: TmdbStoryEpisode }) => {
  const colors = useM3Colors();
  const still = getTmdbImage(episode.stillPath, 'w342');
  const runtimeLabel = formatRuntime(episode.runtime);
  const ratingLabel = formatRating(episode.rating);

  return (
    <View
      style={{
        backgroundColor: colors.surfaceContainerLow,
        borderColor: colors.outlineVariant,
        borderRadius: 18,
        borderWidth: 1,
        marginBottom: 10,
        overflow: 'hidden',
      }}>
      <View style={{ flexDirection: 'row' }}>
        {still ? (
          <Image
            source={{ uri: still }}
            resizeMode="cover"
            resizeMethod="resize"
            style={{
              backgroundColor: colors.surfaceContainer,
              height: 84,
              width: 126,
            }}
          />
        ) : (
          <View
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainer,
              height: 84,
              justifyContent: 'center',
              width: 110,
            }}>
            <MaterialCommunityIcons
              name="television-play"
              size={26}
              color={colors.outline}
            />
          </View>
        )}
        <View style={{ flex: 1, justifyContent: 'center', padding: 12 }}>
          <AppText
            role="labelSmallEmphasized"
            style={{ color: colors.primary, letterSpacing: 0.4 }}>
            {`S${episode.seasonNumber} · E${String(episode.episodeNumber).padStart(2, '0')}`}
          </AppText>
          <AppText
            role="titleSmallEmphasized"
            numberOfLines={2}
            style={{ color: colors.onSurface, marginTop: 2 }}>
            {episode.title}
          </AppText>
          {(episode.airDate || runtimeLabel || ratingLabel) ? (
            <AppText
              role="labelSmall"
              style={{ color: colors.onSurfaceVariant, marginTop: 4 }}>
              {[
                episode.airDate,
                runtimeLabel,
                ratingLabel ? `★ ${ratingLabel}` : undefined,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          ) : null}
        </View>
      </View>
      {episode.overview ? (
        <View style={{ paddingBottom: 12, paddingHorizontal: 12, paddingTop: 4 }}>
          <AppText
            role="bodySmall"
            style={{ color: colors.onSurfaceVariant, lineHeight: 19 }}>
            {episode.overview}
          </AppText>
        </View>
      ) : null}
    </View>
  );
};

const CollectionRow = ({ item }: { item: TmdbStoryCollectionItem }) => {
  const colors = useM3Colors();
  const image = getTmdbImage(item.imagePath, 'w342');

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: colors.surfaceContainerLow,
        borderColor: colors.outlineVariant,
        borderRadius: 22,
        borderWidth: 1,
        flexDirection: 'row',
        marginBottom: 12,
        minHeight: 110,
        overflow: 'hidden',
      }}>
      {image ? (
        <Image
          source={{ uri: image }}
          resizeMode="cover"
          resizeMethod="resize"
          style={{
            alignSelf: 'stretch',
            backgroundColor: colors.surfaceContainer,
            width: 82,
          }}
        />
      ) : (
        <View
          style={{
            alignItems: 'center',
            alignSelf: 'stretch',
            backgroundColor: colors.surfaceContainer,
            justifyContent: 'center',
            width: 82,
          }}>
          <MaterialCommunityIcons
            name="movie-open-outline"
            size={34}
            color={colors.outline}
          />
        </View>
      )}
      <View style={{ flex: 1, padding: 16 }}>
        <AppText role="titleMediumEmphasized" style={{ color: colors.onSurface }}>
          {item.title}
        </AppText>
        {item.subtitle ? (
          <AppText
            role="bodyMedium"
            style={{ color: colors.onSurfaceVariant, marginTop: 4 }}>
            {item.subtitle}
          </AppText>
        ) : null}
        {item.overview ? (
          <AppText
            role="bodySmall"
            numberOfLines={3}
            style={{ color: colors.onSurfaceVariant, lineHeight: 18, marginTop: 6 }}>
            {item.overview}
          </AppText>
        ) : null}
      </View>
    </View>
  );
};

export const CollectionPage: React.FC<CollectionPageProps> = ({
  data,
  onInteract,
}) => {
  const colors = useM3Colors();
  const hasTvSeasons =
    data.mediaType === 'tv' && data.collectionItems.some(item => item.seasonNumber);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | number | null>(
    null,
  );

  useEffect(() => {
    setSelectedSeasonId(data.collectionItems[0]?.id ?? null);
  }, [data.id, data.collectionItems]);

  const activeSeason = useMemo(
    () =>
      data.collectionItems.find(item => item.id === selectedSeasonId) ??
      data.collectionItems[0],
    [data.collectionItems, selectedSeasonId],
  );

  return (
    <>
      <SectionHeading
        icon={
          data.mediaType === 'tv'
            ? 'television-classic'
            : 'filmstrip-box-multiple'
        }
        title={
          data.collectionTitle ||
          (data.mediaType === 'tv' ? 'Seasons & Episodes' : 'Collection')
        }
      />

      {hasTvSeasons ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
            {data.collectionItems.map(season => {
              const selected = activeSeason?.id === season.id;
              return (
                <TouchableOpacity
                  key={season.id}
                  activeOpacity={0.78}
                  onPress={() => {
                    onInteract?.();
                    setSelectedSeasonId(season.id);
                  }}
                  style={{
                    backgroundColor: selected
                      ? colors.primary
                      : colors.surfaceContainerLow,
                    borderColor: selected
                      ? colors.primary
                      : colors.outlineVariant,
                    borderRadius: 999,
                    borderWidth: 1,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}>
                  <AppText
                    role="labelMediumEmphasized"
                    style={{
                      color: selected ? colors.onPrimary : colors.onSurface,
                      fontWeight: '700',
                    }}>
                    {season.title}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {activeSeason ? <CollectionRow item={activeSeason} /> : null}

          {activeSeason?.episodes?.length ? (
            <View style={{ marginTop: 4 }}>
              <AppText
                role="labelLargeEmphasized"
                style={{ color: colors.onSurfaceVariant, marginBottom: 10 }}>
                {`${activeSeason.episodes.length} ${
                  activeSeason.episodes.length === 1 ? 'Episode' : 'Episodes'
                }`}
              </AppText>
              {activeSeason.episodes.map(episode => (
                <EpisodeCard key={episode.id} episode={episode} />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        data.collectionItems.map(item => <CollectionRow key={item.id} item={item} />)
      )}
    </>
  );
};

export default CollectionPage;
