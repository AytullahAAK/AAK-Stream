import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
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
  const {glass} = getThemeFromColors(colors);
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
              style={{borderRadius: 18}}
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
          backgroundColor: glass.fill,
          borderColor: glass.border,
          borderRadius: 22,
          borderWidth: StyleSheet.hairlineWidth,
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
            backgroundColor: glass.pillFill,
            borderColor: glass.border,
            borderRadius: 999,
            borderWidth: StyleSheet.hairlineWidth,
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

      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap}}>
        {items.map(item => {
          const busy = resolvingId === item.id;
          const cardContent = (
            <View
              style={{
                backgroundColor: 'transparent',
                width: cardWidth,
              }}>
              <View
                style={{
                  aspectRatio: 2 / 3,
                  backgroundColor: colors.surfaceContainer,
                  borderColor: glass.border,
                  borderRadius: 18,
                  borderWidth: StyleSheet.hairlineWidth,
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
                      backgroundColor: 'rgba(15, 19, 28, 0.72)',
                      borderColor: 'rgba(244, 241, 234, 0.22)',
                      borderRadius: 999,
                      borderWidth: StyleSheet.hairlineWidth,
                      flexDirection: 'row',
                      gap: 3,
                      left: 8,
                      paddingHorizontal: 7,
                      paddingVertical: 3,
                      position: 'absolute',
                      top: 8,
                    }}>
                    <MaterialCommunityIcons name="star" size={11} color="#F5C518" />
                    <AppText
                      role="labelSmallEmphasized"
                      style={{color: '#F5F3EE', fontSize: 10, fontWeight: '700'}}>
                      {item.rating.toFixed(1)}
                    </AppText>
                  </View>
                ) : null}

                {busy ? (
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: 'rgba(15, 19, 28, 0.56)',
                      bottom: 0,
                      justifyContent: 'center',
                      left: 0,
                      position: 'absolute',
                      right: 0,
                      top: 0,
                    }}>
                    <ActivityIndicator size="small" color="#F5F3EE" />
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
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.title}
                borderRadius={18}
                focusScale={1.03}
                onPress={() => onPressItem(item)}>
                {() => cardContent}
              </TVFocusable>
            );
          }

          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.78}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => onPressItem(item)}>
              {cardContent}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default RecommendedTab;
