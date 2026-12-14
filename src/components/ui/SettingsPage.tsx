import React from 'react';
import {FlatList, View} from 'react-native';
import {isTV} from '../../lib/tv';
import {useResponsiveLayout} from '../../lib/layout/responsive';
import {SettingsSearchScrollView, useSettingsSearchTarget} from './SettingsSearchTarget';
import SettingsSection from './SettingsSection';
import Surface from './Surface';
import AppText from './Text';
import BackToTopButton, {useBackToTopControl} from '../BackToTopButton';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {useFloatingTabBarInset} from '../navigation/FloatingTabBarInsetContext';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isColorDark} from '../../theme/tokens';

// React.Children does not descend into fragments: flatten them explicitly so
// platform/conditional groups do not mount a whole section as one list row.
export const flattenSettingsChildren = (children: React.ReactNode): React.ReactNode[] =>
  React.Children.toArray(children).flatMap(child =>
    React.isValidElement<{children?: React.ReactNode}>(child) && child.type === React.Fragment
      ? flattenSettingsChildren(child.props.children)
      : [child],
  );

// Row and section windowing keeps native controls outside the initial viewport
// out of the cold mount. TV retains a continuous tree for directional focus.
const SettingsPage = ({children, searchFallback}: {
  children: React.ReactNode;
  searchFallback?: Readonly<Record<string, string>>;
}) => {
  const colors = useM3Colors();
  const isDark = isColorDark(colors?.background || colors?.surface);
  const cardLevel = isDark ? 'low' : 'lowest';
  const searchTarget = useSettingsSearchTarget();
  const floatingTabBarInset = useFloatingTabBarInset();
  const {contentMaxWidth, uiScale} = useResponsiveLayout(isTV);
  const horizontalPad = Math.round(16 * uiScale);
  const listRef = React.useRef<FlatList<React.ReactNode>>(null);
  const {showBackToTop, handleBackToTopScroll} = useBackToTopControl(260);
  const [ready, setReady] = React.useState(isTV);
  React.useEffect(() => {
    if (isTV || searchTarget) return;
    // Keep native control mounts out of the navigation animation.
    const cancelIdle = scheduleWhenIdle(() => setReady(true), 0, true);
    const fallbackTimer = setTimeout(() => setReady(true), 450);
    return () => {
      cancelIdle();
      clearTimeout(fallbackTimer);
    };
  }, [searchTarget]);
  const items = flattenSettingsChildren(children);
  if (isTV || searchTarget) {
    return (
      <SettingsSearchScrollView searchFallback={searchFallback} focusable={false} accessible={false}
        className="h-full w-full bg-transparent"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: 40 + floatingTabBarInset, paddingTop: 16}}>
        <View style={{paddingHorizontal: 16}}>{items}</View>
      </SettingsSearchScrollView>
    );
  }
  const rows = items.flatMap<React.ReactNode>(item => {
    if (!React.isValidElement<{title: string; children: React.ReactNode}>(item) || item.type !== SettingsSection) return [item];
    const sectionRows = flattenSettingsChildren(item.props.children);
    return [
      <AppText
        key={String(item.key) + ':title'}
        role="titleSmall"
        style={{
          color: colors?.primary ?? colors?.onSurfaceVariant,
          marginBottom: 8,
          paddingHorizontal: 8,
        }}>
        {item.props.title}
      </AppText>,
      ...sectionRows.map((child, index) => (
        <Surface key={String(item.key) + ':row:' + index} level={cardLevel}
          style={{
            overflow: 'hidden',
            borderTopLeftRadius: index === 0 ? 20 : 0,
            borderTopRightRadius: index === 0 ? 20 : 0,
            borderBottomLeftRadius: index === sectionRows.length - 1 ? 20 : 0,
            borderBottomRightRadius: index === sectionRows.length - 1 ? 20 : 0,
            marginBottom: index === sectionRows.length - 1 ? 20 : 0,
          }}>{child}</Surface>
      )),
    ];
  });
  return (
    <View style={{flex: 1}}>
      <FlatList
        ref={listRef}
        className="flex-1 w-full bg-transparent"
        data={ready ? rows : rows.slice(0, 4)}
        renderItem={({item}) => <>{item}</>}
        keyExtractor={(item, index) =>
          React.isValidElement(item) && item.key !== null ? String(item.key) : String(index)
        }
        onScroll={event =>
          handleBackToTopScroll(event.nativeEvent.contentOffset.y)
        }
        scrollEventThrottle={16}
        initialNumToRender={4}
        maxToRenderPerBatch={1}
        updateCellsBatchingPeriod={50}
        windowSize={3}
        removeClippedSubviews={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          alignSelf: 'center',
          maxWidth: isTV ? undefined : contentMaxWidth,
          paddingBottom: 40 + floatingTabBarInset,
          paddingHorizontal: horizontalPad,
          paddingTop: Math.round(16 * uiScale),
          width: '100%',
        }}
      />
      <BackToTopButton
        visible={showBackToTop}
        bottomInset={floatingTabBarInset}
        onPress={() => {
          listRef.current?.scrollToOffset({offset: 0, animated: true});
          handleBackToTopScroll(0);
        }}
      />
    </View>
  );
};
export default SettingsPage;
