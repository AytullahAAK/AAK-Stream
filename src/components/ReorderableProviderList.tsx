import React, {memo, useCallback, useEffect, useMemo, useState} from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import AppText from './ui/Text';
import {EmptyStateView} from './ui/GlassSystem';
import {rippleColor} from './ui/rippleColor';
import {FlatList, Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {MaterialIcons} from '@expo/vector-icons';
import type {ProviderExtension} from '../lib/storage/extensionStorage';
import {settingsStorage} from '../lib/storage/SettingsStorage';
import useContentStore from '../lib/zustand/contentStore';
import {
  moveItem,
  providerOrderKey,
  sortInstalledProviders,
} from '../lib/providerOrder';
import ProviderIcon from './ProviderIcon';
import ProviderAdultBadge from './ProviderAdultBadge';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';

const LONG_PRESS_MS = 300;
const SETTLE_MS = 120;
const ESTIMATED_ROW_HEIGHT = 54;

interface ReorderableProviderListProps {
  providers: ProviderExtension[];
  selectedValue: string;
  primary: string;
  contentPaddingBottom?: number;
  contentPaddingTop?: number;
  onSelect: (provider: ProviderExtension) => void;
  onRemove?: (provider: ProviderExtension) => void;
}

/**
 * Virtualized provider rows for the sources selector. Tap selects; hold a row,
 * then drag it up or down to reorder.
 */
const ReorderableProviderList = ({
  providers,
  selectedValue,
  primary,
  contentPaddingBottom = 14,
  contentPaddingTop = 8,
  onSelect,
  onRemove,
}: ReorderableProviderListProps) => {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const [order, setOrder] = useState(providers);
  const rowHeight = useSharedValue(ESTIMATED_ROW_HEIGHT);
  const dragFrom = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const dragTo = useDerivedValue(() => {
    const from = dragFrom.value;
    if (from < 0) return -1;
    const to = Math.round(from + dragY.value / rowHeight.value);
    return Math.max(0, Math.min(order.length - 1, to));
  }, [order.length]);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) {
      setOrder(providers);
    }
  }, [providers, dragging]);

  useEffect(() => {
    dragFrom.set(-1);
    dragY.set(0);
  }, [order, dragFrom, dragY]);

  const commit = useCallback(
    (from: number, to: number) => {
      setDragging(false);
      if (from < 0 || from === to) {
        dragFrom.set(-1);
        dragY.set(0);
        return;
      }
      const store = useContentStore.getState();
      const visible = new Set(providers.map(providerOrderKey));
      const next = sortInstalledProviders(
        providers,
        moveItem(order, from, to).map(providerOrderKey),
      );
      const reorderedKeys = next.map(providerOrderKey).values();
      const fullOrder = store.installedProviders.map(provider => {
        const key = providerOrderKey(provider);
        return visible.has(key) ? reorderedKeys.next().value ?? key : key;
      });
      setOrder(next);
      settingsStorage.setProviderOrder(fullOrder);
      store.setInstalledProviders(store.installedProviders);
    },
    [providers, order, dragFrom, dragY],
  );

  const onRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const h = event.nativeEvent.layout.height;
      if (h > 0) rowHeight.set(h);
    },
    [rowHeight],
  );

  const keyExtractor = useCallback(
    (item: ProviderExtension) => providerOrderKey(item),
    [],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<ProviderExtension> | null | undefined, index: number) => ({
      length: ESTIMATED_ROW_HEIGHT,
      offset: ESTIMATED_ROW_HEIGHT * index,
      index,
    }),
    [],
  );

  const selectedBg = isDark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(24, 28, 36, 0.10)';
  const rowRippleColor = useMemo(
    () => rippleColor(colors.onSurface),
    [colors.onSurface],
  );

  const renderItem = useCallback(
    ({item, index}: {item: ProviderExtension; index: number}) => (
      <ProviderRow
        item={item}
        index={index}
        count={order.length}
        isSelected={item.value === selectedValue}
        primary={primary}
        onSurfaceColor={colors.onSurface}
        onSurfaceVariantColor={colors.onSurfaceVariant}
        selectedBg={selectedBg}
        rippleColorValue={rowRippleColor}
        pillFillColor={glass.pillFill}
        pillBorderColor={glass.border}
        rowHeight={rowHeight}
        dragFrom={dragFrom}
        dragTo={dragTo}
        dragY={dragY}
        onSelect={onSelect}
        onRemove={onRemove}
        onDrop={commit}
        onDragChange={setDragging}
        onLayout={index === 0 ? onRowLayout : undefined}
      />
    ),
    [
      order.length,
      selectedValue,
      primary,
      colors.onSurface,
      colors.onSurfaceVariant,
      selectedBg,
      rowRippleColor,
      glass.pillFill,
      glass.border,
      rowHeight,
      dragFrom,
      dragTo,
      dragY,
      onSelect,
      onRemove,
      commit,
      onRowLayout,
    ],
  );

  const contentStyle = useMemo(
    () => ({
      paddingHorizontal: 8,
      paddingTop: contentPaddingTop,
      paddingBottom: contentPaddingBottom,
    }),
    [contentPaddingTop, contentPaddingBottom],
  );

  return (
    <FlatList
      data={order}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      getItemLayout={getItemLayout}
      scrollEnabled={!dragging}
      showsVerticalScrollIndicator={false}
      initialNumToRender={10}
      maxToRenderPerBatch={8}
      updateCellsBatchingPeriod={16}
      windowSize={9}
      removeClippedSubviews={Platform.OS === 'android' && !dragging}
      ListEmptyComponent={
        <EmptyStateView
          compact
          icon="layers-off-outline"
          title="No sources installed"
          message="Install a content source in Settings to browse titles."
        />
      }
      contentContainerStyle={contentStyle}
      style={styles.listFlex}
    />
  );
};

interface ProviderRowProps {
  item: ProviderExtension;
  index: number;
  count: number;
  isSelected: boolean;
  primary: string;
  onSurfaceColor: string;
  onSurfaceVariantColor: string;
  selectedBg: string;
  rippleColorValue: string;
  pillFillColor: string;
  pillBorderColor: string;
  rowHeight: SharedValue<number>;
  dragFrom: SharedValue<number>;
  dragTo: SharedValue<number>;
  dragY: SharedValue<number>;
  onSelect: (provider: ProviderExtension) => void;
  onRemove?: (provider: ProviderExtension) => void;
  onDrop: (from: number, to: number) => void;
  onDragChange: (dragging: boolean) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}

const triggerHaptic = () => {
  if (settingsStorage.isHapticFeedbackEnabled()) {
    ReactNativeHapticFeedback.trigger('effectHeavyClick', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });
  }
};

const ProviderRow = memo(
  ({
    item,
    index,
    count,
    isSelected,
    primary,
    onSurfaceColor,
    onSurfaceVariantColor,
    selectedBg,
    rippleColorValue,
    pillFillColor,
    pillBorderColor,
    rowHeight,
    dragFrom,
    dragTo,
    dragY,
    onSelect,
    onRemove,
    onDrop,
    onDragChange,
    onLayout,
  }: ProviderRowProps) => {
    const panGesture = useMemo(() => {
      const targetIndex = () => {
        'worklet';
        const to = Math.round(dragFrom.get() + dragY.get() / rowHeight.get());
        return Math.max(0, Math.min(count - 1, to));
      };

      return Gesture.Pan()
        .activateAfterLongPress(LONG_PRESS_MS)
        .onStart(() => {
          dragFrom.set(index);
          dragY.set(0);
          runOnJS(onDragChange)(true);
          runOnJS(triggerHaptic)();
        })
        .onUpdate(event => {
          dragY.set(event.translationY);
        })
        .onEnd(() => {
          const from = dragFrom.get();
          if (from < 0) {
            dragY.set(0);
            runOnJS(onDrop)(-1, -1);
            return;
          }
          const to = targetIndex();
          dragY.set(
            withTiming(
              (to - from) * rowHeight.get(),
              {duration: SETTLE_MS},
              finished => {
                if (finished) runOnJS(onDrop)(from, to);
              },
            ),
          );
        })
        .onFinalize((_event, success) => {
          if (!success && dragFrom.get() === index) {
            dragFrom.set(-1);
            dragY.set(0);
            runOnJS(onDragChange)(false);
          }
        });
    }, [index, count, dragFrom, dragY, rowHeight, onDragChange, onDrop]);

    const rowStyle = useAnimatedStyle(() => {
      const from = dragFrom.value;
      if (from < 0) {
        return {transform: [{translateY: 0}, {scale: 1}], zIndex: 0};
      }
      if (from === index) {
        return {
          transform: [{translateY: dragY.value}, {scale: 1.02}],
          zIndex: 10,
        };
      }
      const to = dragTo.value;
      let shift = 0;
      if (from < to && index > from && index <= to) shift = -rowHeight.value;
      else if (from > to && index < from && index >= to) shift = rowHeight.value;
      return {
        transform: [{translateY: shift}, {scale: 1}],
        zIndex: 0,
      };
    });

    const rippleConfig = useMemo(
      () => ({color: rippleColorValue, borderless: false}),
      [rippleColorValue],
    );

    const handleSelectPress = useCallback(() => {
      onSelect(item);
    }, [onSelect, item]);

    const handleRemovePress = useCallback(() => {
      onRemove?.(item);
    }, [onRemove, item]);

    return (
      <Animated.View
        onLayout={onLayout}
        style={[styles.rowOuter, rowStyle]}>
        <View
          style={[
            styles.rowCard,
            {
              backgroundColor: isSelected ? selectedBg : 'transparent',
              paddingRight: onRemove ? 8 : 0,
            },
          ]}>
          <GestureDetector gesture={panGesture}>
            <Pressable
              onPress={handleSelectPress}
              android_ripple={rippleConfig}
              style={[
                styles.rowTapArea,
                {paddingRight: onRemove ? 6 : 16},
              ]}
              accessibilityRole="button"
              accessibilityLabel={item.display_name}
              accessibilityHint="Hold and drag to reorder"
              accessibilityState={{selected: isSelected}}>
              <View style={styles.rowLeft}>
                <ProviderIcon
                  uri={item.icon}
                  name={item.display_name}
                  size={20}
                  background={pillFillColor}
                  color={isSelected ? primary : onSurfaceVariantColor}
                />
                <AppText
                  role={isSelected ? 'cardTitle' : 'body'}
                  numberOfLines={1}
                  style={[
                    styles.rowTitle,
                    {
                      color: isSelected
                        ? onSurfaceColor
                        : onSurfaceVariantColor,
                    },
                  ]}>
                  {item.display_name}
                </AppText>
                {item.adult === true && <ProviderAdultBadge />}
              </View>
              {isSelected && (
                <MaterialIcons name="check" size={20} color={primary} />
              )}
            </Pressable>
          </GestureDetector>
          {onRemove ? (
            <Pressable
              hitSlop={{top: 8, bottom: 8, left: 6, right: 8}}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.display_name}`}
              onPress={handleRemovePress}
              android_ripple={{color: rippleColorValue, borderless: true, radius: 18}}
              style={[
                styles.removeBtn,
                {
                  backgroundColor: pillFillColor,
                  borderColor: pillBorderColor,
                },
              ]}>
              <MaterialIcons
                name="close"
                size={15}
                color={onSurfaceVariantColor}
              />
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    );
  },
);

const styles = StyleSheet.create({
  listFlex: {
    flex: 1,
  },
  rowOuter: {
    paddingVertical: 2,
  },
  rowCard: {
    alignItems: 'center',
    borderRadius: 12,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  rowHighlight: {
    borderRadius: 12,
  },
  rowTapArea: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingVertical: 13,
  },
  rowLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    flex: 1,
    marginRight: 8,
    minWidth: 0,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 15.5,
    marginLeft: 10,
  },
  removeBtn: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    height: 28,
    justifyContent: 'center',
    marginLeft: 6,
    width: 28,
  },
});

export default memo(ReorderableProviderList);
