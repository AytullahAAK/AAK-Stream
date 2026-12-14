import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {useNavigation, type CompositeNavigationProp} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import React, {useCallback, useMemo, useState} from 'react';
import {
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import ReactNativeHapticFeedback, {
  HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import type {HomeStackParamList, RootStackParamList} from '../App';
import {rippleColor} from './ui/rippleColor';
import {resolveContinueWatchingOfflinePlayback} from '../lib/player/offlineContinueWatching';
import {getContinueWatchingRow} from '../lib/player/upNext';
import {settingsStorage, watchProgressStorage} from '../lib/storage';
import {showAppDialog} from '../lib/zustand/appDialogStore';
import useDownloadsStore from '../lib/zustand/downloadsStore';
import useContinueWatchingStore, {
  type ContinueWatchingItem,
} from '../lib/zustand/continueWatchingStore';
import useLocalContentStore from '../lib/zustand/localContentStore';
import {localContentId, localContentInfo, localContentLink} from '../lib/localContent/library';
import {getLocalContinueWatching} from '../lib/localContent/playback';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import AppText from './ui/Text';
import {isTV} from '../lib/tv/constants';
import {TVFocusable} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';

interface ContinueWatchingCardProps {
  item: ContinueWatchingItem;
  width?: number;
  selected?: boolean;
  selectionMode?: boolean;
  onOpen: (item: ContinueWatchingItem) => void;
  onLongPress: (item: ContinueWatchingItem) => void;
  onRemove?: (item: ContinueWatchingItem) => void;
}

export function removeContinueWatchingEntry(id: string) {
  const localId = localContentId(id);
  if (localId) {
    useLocalContentStore.getState().clearPlayback(localId);
  } else {
    useContinueWatchingStore.getState().removeItem(id);
  }
}

export function useContinueWatchingItems(localOnly = false) {
  const storedItems = useContinueWatchingStore(state => state.items);
  const localTitles = useLocalContentStore(state => state.titles);

  return useMemo(() => {
    const localItems: ContinueWatchingItem[] = localTitles.flatMap(title => {
      const target = getLocalContinueWatching(title, uri => {
        return watchProgressStorage.getProgress(uri) || undefined;
      });
      if (!target) return [];
      const link = localContentLink(title.id);
      return [
        {
          id: link,
          infoUrl: link,
          providerValue: 'local',
          title: title.metadata?.title || title.name,
          episodeTitle: target.title,
          seasonTitle: target.seasonTitle,
          episode: {
            id: target.episode.uri,
            link: target.episode.uri,
            title: target.title,
          },
          type: localContentInfo(title).type || 'series',
          poster: title.metadata?.poster,
          background: title.metadata?.background,
          position: target.position,
          duration: target.duration,
          updatedAt: target.updatedAt,
        },
      ];
    });
    return getContinueWatchingRow([
      ...(localOnly ? [] : storedItems),
      ...localItems,
    ]);
  }, [storedItems, localTitles, localOnly]);
}

const formatRemainingTime = (
  position: number,
  duration: number,
): string | undefined => {
  if (!(duration > 0)) return undefined;
  const remaining = Math.max(0, Math.round(duration - position));
  if (remaining === 0) return undefined;
  if (remaining < 60) return `${remaining}s left`;
  const mins = Math.round(remaining / 60);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
};

const ContinueWatchingSeparator = () => <View style={{width: 12}} />;

export const ContinueWatchingCard = React.memo(function ContinueWatchingCard({
  item,
  width = isTV ? 252 : 232,
  selected = false,
  selectionMode = false,
  onOpen,
  onLongPress,
  onRemove,
}: ContinueWatchingCardProps) {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const focusBorderColor = useTVFocusBorderColor();
  const artwork = item.background || item.poster;
  const episodeTitle =
    item.episodeTitle ||
    (item.episode?.title && item.episode.title !== item.title
      ? item.episode.title
      : undefined);
  const progressColor = colors.primary;
  const progress =
    item.duration > 0
      ? Math.min(100, Math.max(0, (item.position / item.duration) * 100))
      : 0;
  const remainingLabel = formatRemainingTime(item.position, item.duration);
  const subLabel =
    episodeTitle && remainingLabel
      ? `${episodeTitle} · ${remainingLabel}`
      : episodeTitle || remainingLabel || 'Resume watching';

  const renderCardBody = (focused = false) => (
    <View style={{width}}>
      <View
        style={{
          aspectRatio: 16 / 9,
          backgroundColor: colors.surfaceContainer,
          borderColor: selected
            ? colors.primary
            : focused
              ? focusBorderColor
              : colors.outlineVariant,
          borderRadius: 16,
          borderWidth: selected ? 2 : focused ? 2.5 : StyleSheet.hairlineWidth,
          overflow: 'hidden',
          position: 'relative',
          width: '100%',
        }}>
        {artwork ? (
          <Image
            source={{uri: artwork}}
            resizeMode="cover"
            resizeMethod="resize"
            fadeDuration={0}
            style={{height: '100%', width: '100%'}}
          />
        ) : (
          <View
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHighest,
              height: '100%',
              justifyContent: 'center',
              width: '100%',
            }}>
            <AppText
              role="headlineMediumEmphasized"
              style={{color: colors.onSurfaceVariant}}>
              {item.title.slice(0, 1).toUpperCase()}
            </AppText>
          </View>
        )}

        <LinearGradient
          pointerEvents="none"
          colors={['rgba(10, 12, 16, 0)', 'rgba(10, 12, 16, 0.84)']}
          style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: '54%'}}
        />

        {selectionMode ? (
          <View
            style={{
              alignItems: 'center',
              backgroundColor: selected
                ? colors.primary
                : glass.artworkButtonFill,
              borderColor: selected ? colors.primary : glass.artworkBorder,
              borderRadius: 12,
              borderWidth: 1,
              height: 24,
              justifyContent: 'center',
              position: 'absolute',
              right: 10,
              top: 10,
              width: 24,
              zIndex: 5,
            }}>
            {selected ? (
              <MaterialCommunityIcons
                name="check"
                size={15}
                color={colors.onPrimary}
              />
            ) : null}
          </View>
        ) : remainingLabel ? (
          <View
            style={{
              backgroundColor: glass.artworkPillFill,
              borderColor: glass.artworkBorder,
              borderRadius: 999,
              borderWidth: StyleSheet.hairlineWidth,
              left: 10,
              paddingHorizontal: 8,
              paddingVertical: 3,
              position: 'absolute',
              top: 10,
              zIndex: 4,
            }}>
            <AppText
              role="labelSmallEmphasized"
              style={{
                color: '#F5F3EE',
                fontSize: 10,
                fontWeight: '700',
              }}>
              {remainingLabel}
            </AppText>
          </View>
        ) : null}

        <View
          pointerEvents="none"
          style={{
            alignItems: 'center',
            bottom: 12,
            flexDirection: 'row',
            gap: 9,
            left: 10,
            position: 'absolute',
            right: 10,
            zIndex: 4,
          }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: glass.artworkButtonFill,
              borderColor: glass.artworkBorder,
              borderRadius: 15,
              borderWidth: 1,
              height: 30,
              justifyContent: 'center',
              width: 30,
            }}>
            <MaterialCommunityIcons name="play" size={16} color="#F5F3EE" />
          </View>
          <View
            style={{
              backgroundColor: 'rgba(244, 242, 237, 0.24)',
              borderRadius: 3,
              flex: 1,
              height: 4,
              overflow: 'hidden',
            }}>
            <View
              style={{
                backgroundColor: progressColor,
                borderRadius: 3,
                height: 4,
                width: `${Math.max(progress, progress > 0 ? 5 : 0)}%`,
              }}
            />
          </View>
        </View>
      </View>

      <AppText
        role="labelLargeEmphasized"
        numberOfLines={1}
        style={{
          color: selected ? colors.primary : colors.onSurface,
          marginTop: 8,
          paddingHorizontal: 2,
        }}>
        {item.title}
      </AppText>
      <AppText
        role="labelSmall"
        numberOfLines={1}
        style={{
          color: colors.onSurfaceVariant,
          marginTop: 2,
          paddingHorizontal: 2,
        }}>
        {subLabel}
      </AppText>
    </View>
  );

  const removeButtonOverlay =
    !selectionMode && onRemove ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.title} from Continue Watching`}
        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        onPress={() => onRemove(item)}
        android_ripple={{color: rippleColor('#FFFFFF'), borderless: true, radius: 22}}
        style={{
          alignItems: 'center',
          backgroundColor: glass.artworkButtonFill,
          borderColor: glass.artworkBorder,
          borderRadius: 14,
          borderWidth: StyleSheet.hairlineWidth,
          height: 28,
          justifyContent: 'center',
          position: 'absolute',
          right: 8,
          top: 8,
          width: 28,
          zIndex: 8,
        }}>
        <MaterialCommunityIcons name="close" size={15} color="#F5F3EE" />
      </Pressable>
    ) : null;

  if (isTV) {
    return (
      <View style={{position: 'relative', width}}>
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, ${subLabel}`}
          borderRadius={16}
          focusScale={1.03}
          onPress={() => onOpen(item)}
          onLongPress={() => onLongPress(item)}>
          {({focused}) => renderCardBody(focused)}
        </TVFocusable>
        {removeButtonOverlay}
      </View>
    );
  }

  return (
    <View style={{position: 'relative', width}}>
      <TouchableOpacity
        activeOpacity={0.82}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${subLabel}`}
        onPress={() => onOpen(item)}
        onLongPress={() => onLongPress(item)}
        style={{
          borderRadius: 16,
          overflow: 'hidden',
        }}>
        {renderCardBody(false)}
      </TouchableOpacity>
      {removeButtonOverlay}
    </View>
  );
});

const ContinueWatching = ({localOnly = false}: {localOnly?: boolean}) => {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const navigation = useNavigation<
    CompositeNavigationProp<
      NativeStackNavigationProp<HomeStackParamList>,
      NativeStackNavigationProp<RootStackParamList>
    >
  >();
  const items = useContinueWatchingItems(localOnly);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const isSelectionMode = selectedIds.size > 0;

  const triggerHaptic = useCallback(
    (type: HapticFeedbackTypes = HapticFeedbackTypes.effectTick) => {
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger(type, {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
    },
    [],
  );

  const handleCardPress = useCallback(
    async (item: ContinueWatchingItem) => {
      if (isSelectionMode) {
        triggerHaptic(HapticFeedbackTypes.effectTick);
        setSelectedIds(prev => {
          const next = new Set(prev);
          if (next.has(item.id)) {
            next.delete(item.id);
          } else {
            next.add(item.id);
          }
          return next;
        });
      } else {
        const offlinePlayerParams = await resolveContinueWatchingOfflinePlayback(
          item,
          useDownloadsStore.getState().downloads,
          {alwaysCast: !isTV && settingsStorage.isAlwaysCastMode()},
        );
        if (offlinePlayerParams) {
          navigation.navigate('Player', offlinePlayerParams);
          return;
        }
        navigation.navigate('Info', {
          link: item.infoUrl,
          provider: item.providerValue,
          poster: item.poster || item.background,
        });
      }
    },
    [isSelectionMode, navigation, triggerHaptic],
  );

  const handleCardLongPress = useCallback(
    (item: ContinueWatchingItem) => {
      triggerHaptic(HapticFeedbackTypes.impactMedium);
      setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.add(item.id);
        }
        return next;
      });
    },
    [triggerHaptic],
  );

  const handleExitSelection = useCallback(() => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    setSelectedIds(new Set());
  }, [triggerHaptic]);

  const handleStartSelection = useCallback(() => {
    if (items[0]) handleCardLongPress(items[0]);
  }, [items, handleCardLongPress]);

  const handleToggleSelectAll = useCallback(() => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map(item => item.id)));
    }
  }, [items, selectedIds.size, triggerHaptic]);

  const handleDeletePress = useCallback(() => {
    if (selectedIds.size === 0) return;

    triggerHaptic(HapticFeedbackTypes.effectHeavyClick);
    const count = selectedIds.size;

    showAppDialog({
      title: `Clear History?`,
      message: `Are you sure you want to remove ${count} ${
        count === 1 ? 'title' : 'titles'
      } from your continue watching history?`,
      variant: 'warning',
      actions: [
        {label: 'Cancel'},
        {
          label: 'Clear',
          variant: 'destructive',
          onPress: () => {
            selectedIds.forEach(id => {
              removeContinueWatchingEntry(id);
            });
            setSelectedIds(new Set());
          },
        },
      ],
    });
  }, [selectedIds, triggerHaptic]);

  const handleRemoveSingle = useCallback(
    (item: ContinueWatchingItem) => {
      triggerHaptic(HapticFeedbackTypes.effectClick);
      removeContinueWatchingEntry(item.id);
    },
    [triggerHaptic],
  );

  const handleOpenSeeAll = useCallback(() => {
    triggerHaptic(HapticFeedbackTypes.effectTick);
    navigation.navigate('ContinueWatching', {localOnly});
  }, [localOnly, navigation, triggerHaptic]);

  const listContentStyle = useMemo(
    () => ({
      paddingVertical: 10,
      paddingHorizontal: 20,
      overflow: 'visible' as const,
    }),
    [],
  );

  const keyExtractor = useCallback((item: ContinueWatchingItem) => item.id, []);

  const renderContinueCard = useCallback(
    ({item}: {item: ContinueWatchingItem}) => (
      <ContinueWatchingCard
        item={item}
        selected={selectedIds.has(item.id)}
        selectionMode={isSelectionMode}
        onOpen={handleCardPress}
        onLongPress={handleCardLongPress}
        onRemove={handleRemoveSingle}
      />
    ),
    [handleCardLongPress, handleCardPress, handleRemoveSingle, isSelectionMode, selectedIds],
  );

  if (items.length === 0) {
    return null;
  }

  const isAllSelected = items.length > 0 && selectedIds.size === items.length;

  return (
    <View style={{gap: 10, marginTop: 22}}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: 20,
        }}>
        <View style={{flex: 1, marginRight: 8}}>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 6,
              marginBottom: 2,
            }}>
            <MaterialCommunityIcons
              name="play-circle-outline"
              size={12}
              color={colors.primary}
            />
            <AppText
              role="labelSmallEmphasized"
              style={{
                color: colors.primary,
                fontSize: 10,
                letterSpacing: 1.2,
              }}>
              {isSelectionMode
                ? `${selectedIds.size} SELECTED`
                : `UP NEXT · ${items.length}`}
            </AppText>
          </View>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 8,
            }}>
            {isSelectionMode ? (
              isTV ? (
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel="Exit Continue Watching selection"
                  onPress={handleExitSelection}
                  style={{padding: 4}}>
                  <MaterialCommunityIcons
                    name="close"
                    size={20}
                    color={colors.onBackground}
                  />
                </TVFocusable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Exit Continue Watching selection"
                  onPress={handleExitSelection}
                  android_ripple={{color: rippleColor(colors.onSurface), borderless: true, radius: 22}}
                  style={{padding: 8, minHeight: 40, minWidth: 40, alignItems: 'center', justifyContent: 'center'}}
                  hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                  <MaterialCommunityIcons
                    name="close"
                    size={22}
                    color={colors.onBackground}
                  />
                </Pressable>
              )
            ) : null}
            <AppText
              role="titleLargeEmphasized"
              numberOfLines={1}
              style={{color: colors.onBackground, flex: 1}}>
              Continue watching
            </AppText>
          </View>
        </View>

        {isSelectionMode ? (
          <View style={{alignItems: 'center', flexDirection: 'row', gap: 6}}>
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Select all Continue Watching items"
                onPress={handleToggleSelectAll}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 6,
                }}>
                <MaterialIcons
                  name="select-all"
                  size={22}
                  color={
                    isAllSelected ? colors.primary : colors.onSurfaceVariant
                  }
                />
              </TVFocusable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select all Continue Watching items"
                onPress={handleToggleSelectAll}
                android_ripple={{color: rippleColor(colors.onSurface), borderless: true, radius: 22}}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 40,
                  minWidth: 40,
                  padding: 8,
                }}>
                <MaterialIcons
                  name="select-all"
                  size={22}
                  color={
                    isAllSelected ? colors.primary : colors.onSurfaceVariant
                  }
                />
              </Pressable>
            )}
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Clear selected Continue Watching items"
                disabled={selectedIds.size === 0}
                onPress={handleDeletePress}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.errorContainer,
                  borderRadius: 10,
                  width: 36,
                  height: 36,
                }}>
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={18}
                  color={colors.onErrorContainer}
                />
              </TVFocusable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear selected Continue Watching items"
                disabled={selectedIds.size === 0}
                onPress={handleDeletePress}
                android_ripple={{color: rippleColor(colors.onErrorContainer), borderless: false}}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.errorContainer,
                  borderRadius: 12,
                  overflow: 'hidden',
                  width: 40,
                  height: 40,
                }}>
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={18}
                  color={colors.onErrorContainer}
                />
              </Pressable>
            )}
          </View>
        ) : (
          <View style={{alignItems: 'center', flexDirection: 'row', gap: 8}}>
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Select Continue Watching items"
                onPress={handleStartSelection}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: colors.surfaceContainerHigh,
                  borderRadius: 12,
                }}>
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSurface}}>
                  Select items
                </AppText>
              </TVFocusable>
            ) : null}
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="See all Continue Watching items"
                borderRadius={999}
                onPress={handleOpenSeeAll}
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.secondaryContainer,
                  borderRadius: 999,
                  flexDirection: 'row',
                  gap: 2,
                  paddingLeft: 12,
                  paddingRight: 8,
                  paddingVertical: 6,
                }}>
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSecondaryContainer, fontWeight: '600'}}>
                  See All
                </AppText>
                <MaterialIcons
                  name="chevron-right"
                  size={16}
                  color={colors.onSecondaryContainer}
                />
              </TVFocusable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See all Continue Watching items"
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                onPress={handleOpenSeeAll}
                android_ripple={{color: rippleColor(colors.onSecondaryContainer), borderless: false}}
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.secondaryContainer,
                  borderRadius: 999,
                  flexDirection: 'row',
                  gap: 2,
                  minHeight: 36,
                  overflow: 'hidden',
                  paddingLeft: 12,
                  paddingRight: 8,
                  paddingVertical: 6,
                }}>
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSecondaryContainer, fontWeight: '600'}}>
                  See All
                </AppText>
                <MaterialIcons
                  name="chevron-right"
                  size={16}
                  color={colors.onSecondaryContainer}
                />
              </Pressable>
            )}
          </View>
        )}
      </View>

      <FlatList
        initialNumToRender={isTV ? 8 : 4}
        windowSize={isTV ? 15 : 4}
        maxToRenderPerBatch={6}
        removeClippedSubviews={!isTV}
        horizontal
        data={items}
        keyExtractor={keyExtractor}
        showsHorizontalScrollIndicator={false}
        style={{overflow: 'visible'}}
        contentContainerStyle={listContentStyle}
        ItemSeparatorComponent={ContinueWatchingSeparator}
        renderItem={renderContinueCard}
      />
    </View>
  );
};

export default React.memo(ContinueWatching);
