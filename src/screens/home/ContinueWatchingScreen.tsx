import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type {CompositeNavigationProp} from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import React, {memo, useCallback, useMemo, useRef, useState} from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import ReactNativeHapticFeedback, {
  HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {HomeStackParamList, RootStackParamList} from '../../App';
import {
  ContinueWatchingCard,
  removeContinueWatchingEntry,
  useContinueWatchingItems,
} from '../../components/ContinueWatching';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import BackToTopButton, {useBackToTopControl} from '../../components/BackToTopButton';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import StatusBarScrim from '../../components/ui/StatusBarScrim';
import AppText from '../../components/ui/Text';
import {resolveContinueWatchingOfflinePlayback} from '../../lib/player/offlineContinueWatching';
import {settingsStorage} from '../../lib/storage';
import {isTV} from '../../lib/tv/constants';
import {showAppDialog} from '../../lib/zustand/appDialogStore';
import type {ContinueWatchingItem} from '../../lib/zustand/continueWatchingStore';
import useDownloadsStore from '../../lib/zustand/downloadsStore';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';

type Props = NativeStackScreenProps<HomeStackParamList, 'ContinueWatching'>;

const formatRemainingShort = (position: number, duration: number): string | undefined => {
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

const ContinueWatchingListRow = memo(({
  item,
  selected,
  selectionMode,
  onOpen,
  onLongPress,
  onRemove,
}: {
  item: ContinueWatchingItem;
  selected: boolean;
  selectionMode: boolean;
  onOpen: (item: ContinueWatchingItem) => void;
  onLongPress: (item: ContinueWatchingItem) => void;
  onRemove: (item: ContinueWatchingItem) => void;
}) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const artwork = item.background || item.poster;
  const progress =
    item.duration > 0
      ? Math.min(100, Math.max(0, (item.position / item.duration) * 100))
      : 0;
  const remainingLabel = formatRemainingShort(item.position, item.duration);
  const episodeTitle =
    item.episodeTitle ||
    (item.episode?.title && item.episode.title !== item.title
      ? item.episode.title
      : undefined);

  const rowInner = (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: selected ? colors.secondaryContainer : 'transparent',
        borderColor: selected ? colors.primary : 'transparent',
        borderRadius: 16,
        borderWidth: selected ? 1.5 : 0,
        flexDirection: 'row',
        gap: 14,
        paddingHorizontal: selected ? 10 : 2,
        paddingVertical: 6,
      }}>
      <View
        style={{
          aspectRatio: 16 / 9,
          backgroundColor: colors.surfaceContainer,
          borderRadius: 12,
          overflow: 'hidden',
          position: 'relative',
          width: 144,
        }}>
        {artwork ? (
          <Image
            source={{uri: artwork}}
            resizeMode="cover"
            resizeMethod="resize"
            style={{height: '100%', width: '100%'}}
          />
        ) : (
          <View
            style={{
              alignItems: 'center',
              flex: 1,
              justifyContent: 'center',
            }}>
            <AppText role="titleMediumEmphasized" style={{color: colors.onSurfaceVariant}}>
              {item.title.slice(0, 1).toUpperCase()}
            </AppText>
          </View>
        )}
        <LinearGradient
          pointerEvents="none"
          colors={['transparent', 'rgba(0,0,0,0.68)']}
          style={{bottom: 0, height: '54%', left: 0, position: 'absolute', right: 0}}
        />
        <View
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.28)',
            borderRadius: 2,
            bottom: 6,
            height: 3,
            left: 8,
            overflow: 'hidden',
            position: 'absolute',
            right: 8,
          }}>
          <View
            style={{
              backgroundColor: colors.primary,
              borderRadius: 2,
              height: 3,
              width: `${Math.max(progress, progress > 0 ? 5 : 0)}%`,
            }}
          />
        </View>
      </View>

      <View style={{flex: 1, gap: 3, minWidth: 0}}>
        <AppText
          role="titleSmallEmphasized"
          numberOfLines={2}
          style={{color: colors.onSurface}}>
          {item.title}
        </AppText>
        {episodeTitle ? (
          <AppText
            role="bodySmall"
            numberOfLines={1}
            style={{color: colors.onSurfaceVariant}}>
            {episodeTitle}
          </AppText>
        ) : null}
        <AppText
          role="labelSmall"
          style={{color: colors.primary, fontWeight: '600', marginTop: 2}}>
          {remainingLabel || 'Resume watching'}
        </AppText>
      </View>

      {selectionMode ? (
        <View
          style={{
            alignItems: 'center',
            backgroundColor: selected ? colors.primary : colors.surfaceContainerHighest,
            borderColor: selected ? colors.primary : colors.outlineVariant,
            borderRadius: 13,
            borderWidth: 1,
            height: 26,
            justifyContent: 'center',
            width: 26,
          }}>
          {selected ? (
            <MaterialCommunityIcons name="check" size={16} color={colors.onPrimary} />
          ) : null}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.title} from Continue Watching`}
          hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
          onPress={() => onRemove(item)}
          android_ripple={{
            color: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.10)',
            borderless: true,
          }}
          style={{
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: 18,
            height: 36,
            justifyContent: 'center',
            overflow: 'hidden',
            width: 36,
          }}>
          <MaterialCommunityIcons
            name="close"
            size={18}
            color={colors.onSurfaceVariant}
          />
        </Pressable>
      )}
    </View>
  );

  if (isTV) {
    return (
      <TVFocusable
        accessibilityRole="button"
        accessibilityLabel={item.title}
        borderRadius={18}
        focusScale={1.02}
        onPress={() => onOpen(item)}
        onLongPress={() => onLongPress(item)}>
        {() => rowInner}
      </TVFocusable>
    );
  }

  return (
    <Pressable
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      android_ripple={{
        color: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
        borderless: false,
      }}
      onPress={() => onOpen(item)}
      onLongPress={() => onLongPress(item)}
      style={{borderRadius: 16, overflow: 'hidden'}}>
      {rowInner}
    </Pressable>
  );
});

ContinueWatchingListRow.displayName = 'ContinueWatchingListRow';

const ContinueWatchingScreen = ({navigation, route}: Props) => {
  const localOnly = route.params?.localOnly ?? false;
  const items = useContinueWatchingItems(localOnly);
  const colors = useM3Colors();
  const {glass, isDark} = getThemeFromColors(colors);
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {width: windowWidth} = useWindowDimensions();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);
  const cwListRef = useRef<FlatList<ContinueWatchingItem>>(null);
  const {showBackToTop, handleBackToTopScroll} = useBackToTopControl();
  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    const nextScrolled = offsetY > 8;
    if (nextScrolled !== scrolledRef.current) {
      scrolledRef.current = nextScrolled;
      setScrolled(nextScrolled);
    }
    handleBackToTopScroll(offsetY);
  }, [handleBackToTopScroll]);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const rootNav = navigation as unknown as CompositeNavigationProp<
    NativeStackNavigationProp<HomeStackParamList>,
    NativeStackNavigationProp<RootStackParamList>
  >;

  const isSelectionMode = selectedIds.size > 0;
  const isAllSelected = items.length > 0 && selectedIds.size === items.length;

  const numColumns = useMemo(() => {
    if (viewMode === 'list') return 1;
    if (windowWidth >= 960) return 3;
    return 2;
  }, [viewMode, windowWidth]);

  const cardWidth = useMemo(() => {
    const horizontalPadding = 20 * 2;
    const totalGap = (numColumns - 1) * 16;
    return Math.max(
      160,
      Math.floor((windowWidth - horizontalPadding - totalGap) / numColumns),
    );
  }, [numColumns, windowWidth]);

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
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          return next;
        });
        return;
      }
      const offlinePlayerParams = await resolveContinueWatchingOfflinePlayback(
        item,
        useDownloadsStore.getState().downloads,
        {alwaysCast: !isTV && settingsStorage.isAlwaysCastMode()},
      );
      if (offlinePlayerParams) {
        rootNav.navigate('Player', offlinePlayerParams);
        return;
      }
      navigation.navigate('Info', {
        link: item.infoUrl,
        provider: item.providerValue,
        poster: item.poster || item.background,
      });
    },
    [isSelectionMode, navigation, rootNav, triggerHaptic],
  );

  const handleCardLongPress = useCallback(
    (item: ContinueWatchingItem) => {
      triggerHaptic(HapticFeedbackTypes.impactMedium);
      setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    },
    [triggerHaptic],
  );

  const handleRemoveSingle = useCallback(
    (item: ContinueWatchingItem) => {
      triggerHaptic(HapticFeedbackTypes.effectClick);
      removeContinueWatchingEntry(item.id);
    },
    [triggerHaptic],
  );

  const handleToggleSelectAll = useCallback(() => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map(item => item.id)));
    }
  }, [isAllSelected, items, triggerHaptic]);

  const handleClearSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    triggerHaptic(HapticFeedbackTypes.effectHeavyClick);
    const count = selectedIds.size;
    showAppDialog({
      title: 'Clear History?',
      message: `Remove ${count} ${count === 1 ? 'title' : 'titles'} from Continue Watching? Your Library and downloaded files will not be deleted.`,
      variant: 'warning',
      actions: [
        {label: 'Cancel'},
        {
          label: 'Remove',
          variant: 'destructive',
          onPress: () => {
            selectedIds.forEach(removeContinueWatchingEntry);
            setSelectedIds(new Set());
          },
        },
      ],
    });
  }, [selectedIds, triggerHaptic]);

  const actionRipple = useMemo(
    () => ({
      color: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.10)',
      borderless: false,
    }),
    [isDark],
  );

  const renderItem = useCallback(
    ({item}: {item: ContinueWatchingItem}) =>
      viewMode === 'list' ? (
        <ContinueWatchingListRow
          item={item}
          selected={selectedIds.has(item.id)}
          selectionMode={isSelectionMode}
          onOpen={handleCardPress}
          onLongPress={handleCardLongPress}
          onRemove={handleRemoveSingle}
        />
      ) : (
        <ContinueWatchingCard
          item={item}
          width={cardWidth}
          selected={selectedIds.has(item.id)}
          selectionMode={isSelectionMode}
          onOpen={handleCardPress}
          onLongPress={handleCardLongPress}
          onRemove={handleRemoveSingle}
        />
      ),
    [
      cardWidth,
      handleCardLongPress,
      handleCardPress,
      handleRemoveSingle,
      isSelectionMode,
      selectedIds,
      viewMode,
    ],
  );

  return (
    <TVFocusGuide autoFocus trapFocusRight style={{flex: 1, backgroundColor: 'transparent'}}>
      <StatusBarScrim visible={scrolled} />
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingBottom: 12,
          paddingHorizontal: 20,
          paddingTop: isTV ? 24 : insets.top + 12,
        }}>
        <View style={{alignItems: 'center', flexDirection: 'row', flex: 1, gap: 12}}>
          {isTV ? (
            <TVFocusable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hasTVPreferredFocus
              borderRadius={20}
              onPress={() => navigation.goBack()}
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHigh,
                borderRadius: 20,
                height: 40,
                justifyContent: 'center',
                width: 40,
              }}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={colors.onSurface} />
            </TVFocusable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={4}
              android_ripple={{
                color: actionRipple.color,
                borderless: true,
              }}
              onPress={() => navigation.goBack()}
              style={{
                alignItems: 'center',
                borderRadius: 24,
                height: 44,
                justifyContent: 'center',
                marginLeft: -8,
                overflow: 'hidden',
                width: 44,
              }}>
              <MaterialCommunityIcons name="arrow-left" size={24} color={colors.onSurface} />
            </Pressable>
          )}
          <View style={{flex: 1}}>
            <AppText
              role="headlineSmallEmphasized"
              numberOfLines={1}
              style={{color: colors.onBackground}}>
              Continue Watching
            </AppText>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              {isSelectionMode
                ? `${selectedIds.size} selected`
                : `${items.length} ${items.length === 1 ? 'title' : 'titles'} in progress`}
            </AppText>
          </View>
        </View>

        {isSelectionMode ? (
          <View style={{alignItems: 'center', flexDirection: 'row', gap: 8}}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select all Continue Watching items"
              android_ripple={actionRipple}
              onPress={handleToggleSelectAll}
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHigh,
                borderRadius: 18,
                height: 40,
                justifyContent: 'center',
                overflow: 'hidden',
                width: 40,
              }}>
              <MaterialIcons
                name="select-all"
                size={20}
                color={isAllSelected ? colors.primary : colors.onSurface}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove selected Continue Watching items"
              android_ripple={actionRipple}
              onPress={handleClearSelected}
              style={{
                alignItems: 'center',
                backgroundColor: colors.errorContainer,
                borderRadius: 18,
                height: 40,
                justifyContent: 'center',
                overflow: 'hidden',
                width: 40,
              }}>
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={20}
                color={colors.onErrorContainer}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel selection"
              android_ripple={actionRipple}
              onPress={() => setSelectedIds(new Set())}
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHigh,
                borderRadius: 18,
                height: 40,
                justifyContent: 'center',
                overflow: 'hidden',
                width: 40,
              }}>
              <MaterialCommunityIcons name="close" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        ) : items.length > 0 ? (
          <View style={{alignItems: 'center', flexDirection: 'row', gap: 8}}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={viewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
              android_ripple={actionRipple}
              onPress={() => setViewMode(prev => (prev === 'list' ? 'grid' : 'list'))}
              style={{
                alignItems: 'center',
                backgroundColor: colors.surfaceContainerHigh,
                borderRadius: 20,
                height: 40,
                justifyContent: 'center',
                overflow: 'hidden',
                width: 40,
              }}>
              <MaterialCommunityIcons
                name={viewMode === 'list' ? 'view-list-outline' : 'view-grid-outline'}
                size={20}
                color={colors.onSurface}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select items"
              android_ripple={actionRipple}
              onPress={() => items[0] && handleCardLongPress(items[0])}
              style={{
                alignItems: 'center',
                backgroundColor: colors.secondaryContainer,
                borderRadius: 999,
                justifyContent: 'center',
                minHeight: 40,
                overflow: 'hidden',
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}>
              <AppText
                role="labelMediumEmphasized"
                style={{color: colors.onSecondaryContainer}}>
                Select
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>

      {items.length === 0 ? (
        <View
          style={{
            alignItems: 'center',
            flex: 1,
            justifyContent: 'center',
            paddingHorizontal: 32,
          }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderRadius: 28,
              height: 56,
              justifyContent: 'center',
              marginBottom: 14,
              width: 56,
            }}>
            <MaterialCommunityIcons
              name="play-circle-outline"
              size={28}
              color={colors.primary}
            />
          </View>
          <AppText
            role="titleMediumEmphasized"
            style={{color: colors.onBackground, textAlign: 'center'}}>
            No items in Continue Watching
          </AppText>
          <AppText
            role="bodyMedium"
            style={{
              color: colors.onSurfaceVariant,
              marginTop: 6,
              textAlign: 'center',
            }}>
            Start playing any movie or episode and it will appear here so you can pick right back up.
          </AppText>
          <Pressable
            accessibilityRole="button"
            android_ripple={actionRipple}
            onPress={() => navigation.goBack()}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 999,
              marginTop: 18,
              minHeight: 44,
              justifyContent: 'center',
              overflow: 'hidden',
              paddingHorizontal: 22,
              paddingVertical: 10,
            }}>
            <AppText
              role="labelLargeEmphasized"
              style={{color: colors.onPrimary, fontWeight: '700'}}>
              Back to Home
            </AppText>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={cwListRef}
          key={`cw-${viewMode}-${numColumns}`}
          data={items}
          numColumns={numColumns}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={!isTV}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            gap: viewMode === 'list' ? 12 : 18,
            paddingBottom: isTV ? 48 : floatingTabBarInset + 28,
            paddingHorizontal: 20,
            paddingTop: 8,
          }}
          columnWrapperStyle={numColumns > 1 ? {gap: 16} : undefined}
          renderItem={renderItem}
        />
      )}
      <BackToTopButton
        visible={showBackToTop && !isSelectionMode && items.length > 0}
        bottomInset={floatingTabBarInset}
        onPress={() => {
          cwListRef.current?.scrollToOffset({offset: 0, animated: true});
          handleBackToTopScroll(0);
        }}
      />
    </TVFocusGuide>
  );
};

export default ContinueWatchingScreen;
