import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import {FlatList} from 'react-native-gesture-handler';
import React, {
  memo,
  useCallback,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import type {Post} from '../lib/providers/types';
import {deduplicatePosts} from '../lib/providers/deduplicatePosts';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useNavigation} from '@react-navigation/native';
import {HomeStackParamList} from '../App';
import useContentStore from '../lib/zustand/contentStore';
import useNavigationPreferencesStore from '../lib/zustand/navigationPreferencesStore';
import useTitlePreviewStore from '../lib/zustand/titlePreviewStore';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {
  resolvePostPreview,
  type ResolvedPostPreview,
} from '../lib/providers/postPreview';
import {
  resolveSectionPresentation,
  type CardPresentationVariant,
} from '../lib/home/sectionPresentation';
import SkeletonLoader from './Skeleton';
import MediaPosterCard, {parseAspectRatio} from './MediaPosterCard';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {isTV} from '../lib/tv/constants';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';

import AppText from './ui/Text';
import {beginUIInteraction, endUIInteraction} from '../lib/performance/idleWork';

const MAX_SKELETON_CARDS = 20;
const rowOffsets = new Map<string, number>();
const saveRowOffset = (key: string, offset: number) => {
  rowOffsets.delete(key);
  rowOffsets.set(key, offset);
  if (rowOffsets.size > 120) rowOffsets.delete(rowOffsets.keys().next().value!);
};

const SliderSeparatorDefault = () => <View style={{width: 14}} />;
const SliderSeparatorCompact = () => <View style={{width: 12}} />;

// One memoized cell per post, so the press handler stays stable and
// MediaPosterCard skips re-rendering when the list re-renders.
const SliderPosterItem = memo(
  ({
    item,
    index,
    cardVariant,
    defaultCardWidth,
    defaultAspectRatio,
    defaultCardRadius,
    showRank,
    enableHoldPreview,
    onPressItem,
    onPreviewStart,
    onPreviewRelease,
  }: {
    item: Post;
    index: number;
    cardVariant: CardPresentationVariant;
    defaultCardWidth: number;
    defaultAspectRatio: number;
    defaultCardRadius: number;
    showRank: boolean;
    enableHoldPreview: boolean;
    onPressItem: (item: Post) => void;
    onPreviewStart: (item: Post, preview: ResolvedPostPreview | null) => number;
    onPreviewRelease: (sessionId: number) => void;
  }) => {
    const ratio = parseAspectRatio(item.aspectRatio, defaultAspectRatio);
    const cardWidth = ratio > 1.2 ? 232 : ratio > 0.85 ? 152 : defaultCardWidth;
    const effectiveVariant: CardPresentationVariant =
      ratio > 1.2 ? 'landscape' : cardVariant;
    const preview = useMemo(
      () => (enableHoldPreview ? resolvePostPreview(item) : null),
      [enableHoldPreview, item],
    );
    const activeSessionIdRef = useRef<number | null>(null);
    const handleLongPress = useCallback(() => {
      if (!enableHoldPreview) {
        return;
      }
      activeSessionIdRef.current = onPreviewStart(item, preview);
    }, [enableHoldPreview, item, onPreviewStart, preview]);
    const handleTouchRelease = useCallback(() => {
      const sessionId = activeSessionIdRef.current;
      if (sessionId === null) {
        return;
      }
      activeSessionIdRef.current = null;
      onPreviewRelease(sessionId);
    }, [onPreviewRelease]);

    useEffect(
      () => () => {
        const sessionId = activeSessionIdRef.current;
        if (sessionId !== null) {
          activeSessionIdRef.current = null;
          onPreviewRelease(sessionId);
        }
      },
      [onPreviewRelease],
    );
    const handlePress = useCallback(
      () => onPressItem(item),
      [onPressItem, item],
    );

    return (
      <MediaPosterCard
        title={item.title}
        poster={item.image}
        width={cardWidth}
        aspectRatio={item.aspectRatio ?? ratio}
        borderRadius={item.borderRadius ?? defaultCardRadius}
        cornerTag={item.cornerTag || item.tag}
        variant={effectiveVariant}
        rank={showRank ? index + 1 : undefined}
        onPress={handlePress}
        onLongPress={enableHoldPreview ? handleLongPress : undefined}
        onTouchRelease={preview ? handleTouchRelease : undefined}
      />
    );
  },
);

const Slider = ({
  isLoading,
  title,
  posts,
  filter,
  providerValue,
  scrollKey,
  rowIndex,
  isSearch = false,
  error,
  deferPosts = false,
  enableHoldPreview = false,
}: {
  isLoading: boolean;
  title: string;
  posts: Post[];
  filter: string;
  providerValue?: string;
  scrollKey?: string;
  rowIndex?: number;
  isSearch?: boolean;
  error?: string;
  deferPosts?: boolean;
  enableHoldPreview?: boolean;
}): React.ReactElement => {
  // Explicit row providers must not subscribe recycled/offscreen rows to the
  // global selection change before Home supplies their new data.
  const fallbackProviderValue = useContentStore(state =>
    providerValue ? undefined : state.provider?.value,
  );
  const holdPreviewEnabled = useNavigationPreferencesStore(state =>
    enableHoldPreview ? (state?.holdPreviewEnabled ?? true) : false,
  );
  const colors = useM3Colors();
  const {glass, isDark} = getThemeFromColors(colors);
  const focusBorderColor = useTVFocusBorderColor();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const [isSelected, setSelected] = React.useState('');
  const listRef = useRef<FlatList<Post>>(null);
  const holdPreviewActive = useTitlePreviewStore(
    state => enableHoldPreview && state.activePreview?.dismissOnRelease === true,
  );
  const pendingOffset = useRef<number | undefined>(undefined);
  const interactionKey = `home-row:${scrollKey ?? title}`;
  React.useEffect(
    () => () => {
      endUIInteraction(interactionKey + ':drag');
      endUIInteraction(interactionKey + ':momentum');
    },
    [interactionKey],
  );
  useLayoutEffect(() => {
    if (isTV || !scrollKey || isLoading) return;
    setSelected('');
    pendingOffset.current = rowOffsets.get(scrollKey) ?? 0;
    listRef.current?.scrollToOffset({
      offset: pendingOffset.current,
      animated: false,
    });
  }, [scrollKey, isLoading]);
  const restoreOffset = useCallback(() => {
    if (pendingOffset.current === undefined) return;
    listRef.current?.scrollToOffset({
      offset: pendingOffset.current,
      animated: false,
    });
    pendingOffset.current = undefined;
  }, []);
  const uniquePosts = useMemo(() => deduplicatePosts(posts), [posts]);
  const presentation = useMemo(
    () =>
      resolveSectionPresentation({
        title,
        filter,
        posts: uniquePosts,
        rowIndex,
        isSearch,
      }),
    [title, filter, uniquePosts, rowIndex, isSearch],
  );

  const {width: windowWidth} = useWindowDimensions();
  const skeletonSpan = presentation.cardWidth + presentation.gap;
  const skeletonHeight = Math.round(
    presentation.cardWidth / presentation.cardAspectRatio,
  );
  const skeletonCount = Math.min(
    MAX_SKELETON_CARDS,
    Math.ceil(windowWidth / skeletonSpan) + 1,
  );

  const hasTonalBand =
    !isSearch &&
    (presentation.mode === 'collectionStrip' ||
      presentation.mode === 'animeSculpted');

  const handleMorePress = useCallback(() => {
    navigation.navigate('ScrollList', {
      title: title,
      filter: filter,
      providerValue:
        providerValue || posts[0]?.provider || fallbackProviderValue,
      isSearch: isSearch,
    });
  }, [
    navigation,
    title,
    filter,
    providerValue,
    posts,
    fallbackProviderValue,
    isSearch,
  ]);

  const handleItemPress = useCallback(
    (item: Post) => {
      setSelected('');
      navigation.navigate('Info', {
        link: item.link,
        provider: item.provider || providerValue || fallbackProviderValue,
        poster: item?.image,
      });
    },
    [navigation, providerValue, fallbackProviderValue],
  );

  const handlePreviewStart = useCallback(
    (item: Post, preview: ResolvedPostPreview | null) => {
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectClick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      if (!preview) {
        return useTitlePreviewStore.getState().showPreview({
          richTitle: {
            title: item.title,
            link: item.link,
            poster: item.image,
            providerValue: item.provider || providerValue || fallbackProviderValue,
          },
          dismissOnRelease: false,
          onOpenDetails: () => handleItemPress(item),
        });
      }
      const dismissOnRelease =
        !isTV &&
        useNavigationPreferencesStore.getState().holdPreviewOnlyWhileHolding;
      return useTitlePreviewStore.getState().showPreview({
        preview,
        dismissOnRelease,
        onOpenDetails: () => handleItemPress(item),
      });
    },
    [fallbackProviderValue, handleItemPress, providerValue],
  );

  const handlePreviewRelease = useCallback((sessionId: number) => {
    const active = useTitlePreviewStore.getState().activePreview;
    if (active?.sessionId === sessionId && active.dismissOnRelease) {
      useTitlePreviewStore.getState().dismissPreview(sessionId);
    }
  }, []);

  const renderItem = useCallback(
    ({item, index}: {item: Post; index: number}) => (
      <SliderPosterItem
        item={item}
        index={index}
        cardVariant={presentation.cardVariant}
        defaultCardWidth={presentation.cardWidth}
        defaultAspectRatio={presentation.cardAspectRatio}
        defaultCardRadius={presentation.cardRadius}
        showRank={presentation.showRank}
        enableHoldPreview={holdPreviewEnabled}
        onPressItem={handleItemPress}
        onPreviewStart={handlePreviewStart}
        onPreviewRelease={handlePreviewRelease}
      />
    ),
    [
      handleItemPress,
      handlePreviewRelease,
      handlePreviewStart,
      holdPreviewEnabled,
      presentation,
    ],
  );

  const keyExtractor = useCallback(
    (item: Post, index: number) =>
      JSON.stringify([
        item.provider || providerValue || fallbackProviderValue || '',
        item.link || index,
      ]),
    [providerValue, fallbackProviderValue],
  );

  const SeparatorComponent =
    presentation.gap <= 12 ? SliderSeparatorCompact : SliderSeparatorDefault;

  return (
    <TVFocusGuide
      autoFocus={false}
      style={[
        {
          gap: 10,
          marginTop: rowIndex === 0 ? 22 : 24,
          overflow: 'visible',
        },
        hasTonalBand
          ? {
              backgroundColor: isDark
                ? 'rgba(21, 25, 35, 0.44)'
                : 'rgba(250, 248, 244, 0.56)',
              borderBottomColor: glass.border,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderTopColor: glass.border,
              borderTopWidth: StyleSheet.hairlineWidth,
              paddingBottom: 12,
              paddingTop: 18,
            }
          : null,
      ]}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: 20,
        }}>
        <View style={{flex: 1, marginRight: 12, minWidth: 0}}>
          {!isSearch ? (
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: 6,
                marginBottom: 2,
              }}>
              <MaterialCommunityIcons
                name={presentation.icon}
                size={12}
                color={colors.primary}
              />
              <AppText
                role="labelSmallEmphasized"
                numberOfLines={1}
                style={{
                  color: colors.primary,
                  fontSize: 10,
                  letterSpacing: 1.2,
                }}>
                {presentation.kicker}
              </AppText>
            </View>
          ) : null}
          <AppText
            role="titleLargeEmphasized"
            style={{color: colors.onBackground}}
            numberOfLines={1}>
            {title}
          </AppText>
        </View>

        {filter !== 'recent' && (
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel={`See all ${title}`}
            onPress={handleMorePress}
            borderRadius={18}
            focusScale={1.1}
            focusBorderColor={focusBorderColor}
            style={{
              alignItems: 'center',
              backgroundColor: glass.pillFill,
              borderColor: glass.border,
              borderRadius: 18,
              borderWidth: StyleSheet.hairlineWidth,
              flexShrink: 0,
              justifyContent: 'center',
              minHeight: 34,
              paddingLeft: 13,
              paddingRight: 7,
            }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                flexWrap: 'nowrap',
                height: 24,
                justifyContent: 'center',
              }}>
              <AppText
                role="labelLargeEmphasized"
                numberOfLines={1}
                style={{color: colors.onSurface, marginRight: 2}}>
                See all
              </AppText>
              <MaterialCommunityIcons
                name="chevron-right"
                color={colors.primary}
                size={18}
              />
            </View>
          </TVFocusable>
        )}
      </View>
      {deferPosts ? (
        <View
          accessibilityLabel={title + ' loading'}
          style={{
            height: skeletonHeight + 48,
            marginHorizontal: 20,
            borderRadius: presentation.cardRadius,
            backgroundColor: colors.surfaceContainerLow,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: glass.border,
          }}
        />
      ) : isLoading ? (
        <View className="flex flex-row gap-2 overflow-hidden">
          {Array.from({length: skeletonCount}).map((_, index) => (
            <View
              className="gap-2 flex mb-3 justify-center"
              style={{
                marginLeft: index === 0 ? 20 : 0,
                marginRight: presentation.gap - 4,
              }}
              key={index}>
              <SkeletonLoader
                darkMode={isDark}
                baseColor={colors.surfaceContainerHigh}
                highlightColor={colors.surfaceContainerHighest}
                height={skeletonHeight}
                width={presentation.cardWidth}
                style={{borderRadius: presentation.cardRadius}}
              />
              <SkeletonLoader
                darkMode={isDark}
                baseColor={colors.surfaceContainerHigh}
                highlightColor={colors.surfaceContainerHighest}
                height={14}
                width={Math.round(presentation.cardWidth * 0.85)}
                style={{borderRadius: 7}}
              />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          scrollEnabled={!holdPreviewActive}
          key={isTV ? undefined : scrollKey}
          ref={listRef}
          onScrollBeginDrag={() => {
            restoreOffset();
            beginUIInteraction(interactionKey + ':drag');
          }}
          onScrollEndDrag={() => endUIInteraction(interactionKey + ':drag')}
          onMomentumScrollBegin={() =>
            beginUIInteraction(interactionKey + ':momentum')
          }
          onMomentumScrollEnd={() =>
            endUIInteraction(interactionKey + ':momentum')
          }
          onContentSizeChange={restoreOffset}
          onScroll={
            isTV || !scrollKey
              ? undefined
              : event => {
                  if (pendingOffset.current === undefined)
                    saveRowOffset(scrollKey, event.nativeEvent.contentOffset.x);
                }
          }
          scrollEventThrottle={100}
          showsHorizontalScrollIndicator={false}
          data={uniquePosts}
          extraData={isSelected}
          horizontal
          style={{overflow: 'visible'}}
          contentContainerStyle={{
            paddingVertical: 10,
            paddingHorizontal: 20,
            overflow: 'visible',
          }}
          ItemSeparatorComponent={SeparatorComponent}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          initialNumToRender={skeletonCount}
          maxToRenderPerBatch={isTV ? 8 : 4}
          windowSize={isTV ? 5 : 3}
          removeClippedSubviews={false}
          ListFooterComponent={
            !isLoading && error ? (
              <View className="flex flex-row w-96 justify-center h-10 items-center">
                <AppText
                  role="bodyMedium"
                  className="text-center text-m3-error">
                  {error}
                </AppText>
              </View>
            ) : !isLoading && posts.length === 0 ? (
              <View className="flex flex-row w-96 justify-center h-10 items-center">
                <AppText
                  role="bodyMedium"
                  className="text-center text-m3-on-surface-variant">
                  No content found
                </AppText>
              </View>
            ) : isTV && filter !== 'recent' && posts.length > 0 ? (
              <View
                style={{
                  marginLeft: 14,
                  marginRight: 20,
                  justifyContent: 'center',
                  paddingVertical: 6,
                }}>
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel={`See all ${title}`}
                  onPress={handleMorePress}
                  focusScale={1.05}
                  focusBorderColor={focusBorderColor}
                  borderRadius={presentation.cardRadius}
                  style={{
                    width: presentation.cardWidth,
                    height: skeletonHeight,
                    borderRadius: presentation.cardRadius,
                    backgroundColor: colors.surfaceContainerHigh,
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 12,
                  }}>
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      backgroundColor: colors.surfaceContainerHighest,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 10,
                    }}>
                    <MaterialCommunityIcons
                      name="arrow-right"
                      color={colors.primary}
                      size={26}
                    />
                  </View>
                  <AppText
                    role="labelLargeEmphasized"
                    numberOfLines={2}
                    style={{color: colors.primary, textAlign: 'center'}}>
                    See all
                  </AppText>
                </TVFocusable>
              </View>
            ) : null
          }
        />
      )}
    </TVFocusGuide>
  );
};

export default memo(Slider);
