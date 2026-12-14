import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {memo, useCallback} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import SkeletonLoader from '../../../components/Skeleton';
import {TVFocusable} from '../../../components/tv';
import AppText from '../../../components/ui/Text';
import type {RecommendedTitleItem} from '../../../lib/hooks/useRecommendations';
import {isTV} from '../../../lib/tv/constants';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../../theme/tokens';

interface RecommendedTabProps {
  items: RecommendedTitleItem[];
  isLoading: boolean;
  resolvingId?: string | null;
  sourceGenres?: string[];
  onPressItem: (item: RecommendedTitleItem) => void;
}

const RecommendedCard = memo(
  ({
    item,
    width,
    busy,
    onPress,
  }: {
    item: RecommendedTitleItem;
    width: number;
    busy: boolean;
    onPress: (item: RecommendedTitleItem) => void;
  }) => {
    const colors = useM3Colors();
    const {isDark} = getThemeFromColors(colors);

    const cardContent = (
      <View style={{width}}>
        <View
          style={{
            aspectRatio: 2 / 3,
            backgroundColor: colors.surfaceContainer,
            borderColor: colors.outlineVariant,
            borderRadius: 16,
            borderWidth: 1,
            overflow: 'hidden',
            position: 'relative',
            width: '100%',
          }}>
          {item.poster ? (
            <Image
              source={{uri: item.poster}}
              resizeMode="cover"
              resizeMethod="resize"
              style={{
                backgroundColor: colors.surfaceContainer,
                height: '100%',
                width: '100%',
              }}
            />
          ) : (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainer,
                height: '100%',
                justifyContent: 'center',
                paddingHorizontal: 10,
                width: '100%',
              }}>
              <MaterialCommunityIcons
                name="movie-open-outline"
                size={32}
                color={colors.outline}
              />
            </View>
          )}

          {item.rating ? (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHigh,
                borderRadius: 999,
                flexDirection: 'row',
                gap: 3,
                left: 8,
                paddingHorizontal: 8,
                paddingVertical: 3,
                position: 'absolute',
                top: 8,
              }}>
              <MaterialCommunityIcons name="star" size={11} color="#F5C518" />
              <AppText
                role="labelSmallEmphasized"
                style={{color: colors.onSurface, fontSize: 10, fontWeight: '700'}}>
                {item.rating.toFixed(1)}
              </AppText>
            </View>
          ) : null}

          {busy ? (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: 'rgba(17, 19, 22, 0.56)',
                bottom: 0,
                justifyContent: 'center',
                left: 0,
                position: 'absolute',
                right: 0,
                top: 0,
              }}>
              <ActivityIndicator size="small" color="#FFFFFF" />
            </View>
          ) : null}
        </View>

        <View style={{gap: 2, paddingHorizontal: 2, paddingTop: 7}}>
          <AppText
            role="labelLargeEmphasized"
            numberOfLines={2}
            style={{color: colors.onSurface, lineHeight: 18}}>
            {item.title}
          </AppText>
          {(item.matchReason || item.year) ? (
            <AppText
              role="labelSmall"
              numberOfLines={1}
              style={{color: colors.onSurfaceVariant}}>
              {[item.year, item.matchReason].filter(Boolean).join(' · ')}
            </AppText>
          ) : null}
        </View>
      </View>
    );

    if (isTV) {
      return (
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel={item.title}
          borderRadius={16}
          focusScale={1.03}
          onPress={() => onPress(item)}>
          {() => cardContent}
        </TVFocusable>
      );
    }

    return (
      <TouchableOpacity
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={item.title}
        onPress={() => onPress(item)}
        style={{
          borderRadius: 16,
          overflow: 'hidden',
        }}>
        {cardContent}
      </TouchableOpacity>
    );
  },
);

RecommendedCard.displayName = 'RecommendedCard';

/**
 * Clean poster-grid recommendations inside Details Page driven strictly by
 * content relevance signals rather than generic global feeds.
 */
const RecommendedTab = ({
  items,
  isLoading,
  resolvingId,
  sourceGenres,
  onPressItem,
}: RecommendedTabProps) => {
  const colors = useM3Colors();
  const {width: windowWidth} = useWindowDimensions();

  const columns = isTV
    ? 4
    : windowWidth >= 720
      ? 3
      : 2;
  const gap = 12;
  const cardWidth = Math.max(
    132,
    Math.floor((windowWidth - 36 - gap * (columns - 1)) / columns),
  );

  const renderRecommendedItem = useCallback(
    ({item}: {item: RecommendedTitleItem}) => (
      <RecommendedCard
        item={item}
        width={cardWidth}
        busy={resolvingId === item.id}
        onPress={onPressItem}
      />
    ),
    [cardWidth, onPressItem, resolvingId],
  );

  if (isLoading && items.length === 0) {
    return (
      <View style={{gap: 14, paddingTop: 4}}>
        <SkeletonLoader show height={18} width={220} marginVertical={0} />
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap}}>
          {[0, 1, 2, 3].map(idx => (
            <SkeletonLoader
              key={idx}
              show
              height={Math.round(cardWidth * 1.48)}
              width={cardWidth}
              marginVertical={0}
              style={{borderRadius: 16}}
            />
          ))}
        </View>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View
        style={{
          alignItems: 'center',
          backgroundColor: colors.surfaceContainerLow,
          borderRadius: 20,
          paddingHorizontal: 22,
          paddingVertical: 30,
        }}>
        <MaterialCommunityIcons
          name="movie-search-outline"
          size={30}
          color={colors.primary}
        />
        <AppText
          role="titleSmallEmphasized"
          style={{color: colors.onSurface, marginTop: 10, textAlign: 'center'}}>
          No close matches available yet
        </AppText>
        <AppText
          role="bodySmall"
          style={{
            color: colors.onSurfaceVariant,
            marginTop: 5,
            textAlign: 'center',
          }}>
          Recommendations appear when genre, cast, director, or TMDB signals match this title.
        </AppText>
      </View>
    );
  }

  return (
    <View style={{gap: 14}}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}>
        <View style={{flex: 1, paddingRight: 10}}>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            More like this
          </AppText>
          {sourceGenres?.length ? (
            <AppText
              role="labelMedium"
              numberOfLines={1}
              style={{color: colors.onSurfaceVariant, marginTop: 2}}>
              Based on {sourceGenres.slice(0, 3).join(' · ')}
            </AppText>
          ) : null}
        </View>
        <View
          style={{
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}>
          <AppText
            role="labelSmallEmphasized"
            style={{color: colors.onSurfaceVariant}}>
            {items.length} titles
          </AppText>
        </View>
      </View>

      <FlatList
        key={`rec-grid-${columns}`}
        data={items}
        scrollEnabled={false}
        numColumns={columns}
        keyExtractor={item => item.id}
        renderItem={renderRecommendedItem}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
        windowSize={3}
        removeClippedSubviews={!isTV}
        columnWrapperStyle={columns > 1 ? {gap} : undefined}
        contentContainerStyle={{gap}}
      />
    </View>
  );
};

export default RecommendedTab;
