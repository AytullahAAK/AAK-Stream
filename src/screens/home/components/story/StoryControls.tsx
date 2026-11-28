import React, {useRef, useEffect} from 'react';
import {ScrollView, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../../../../components/ui/Text';
import {TVFocusable} from '../../../../components/tv';
import {isTV} from '../../../../lib/tv/constants';
import type {MaterialColors} from '../../../../theme/colors';
import {getThemeFromColors} from '../../../../theme/tokens';
import type {StoryPage} from './storyUtils';

interface StoryControlsProps {
  pages: StoryPage[];
  pageIndex: number;
  colors: MaterialColors;
  insetsTop: number;
  insetsBottom: number;
  onClose: () => void;
  goToPage: (index: number) => void;
  onInteract?: () => void;
}

export const StoryControls: React.FC<StoryControlsProps> = ({
  pages,
  pageIndex,
  colors,
  insetsTop,
  insetsBottom,
  onClose,
  goToPage,
  onInteract,
}) => {
  const {glass} = getThemeFromColors(colors);
  const chapterScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    chapterScrollRef.current?.scrollTo({
      x: Math.max(0, pageIndex * 92 - 80),
      animated: true,
    });
  }, [pageIndex]);

  return (
    <>
      {/* Top AAK Stream Explore Header + Progress Indicators */}
      <View
        style={{
          backgroundColor: glass.fillStrong,
          borderBottomColor: glass.border,
          borderBottomWidth: 1,
          left: 0,
          paddingBottom: 10,
          paddingTop: insetsTop + 10,
          position: 'absolute',
          right: 0,
          top: 0,
          zIndex: 90,
        }}>
        {/* Segmented Progress Bars */}
        <View
          style={{
            flexDirection: 'row',
            gap: 6,
            paddingHorizontal: 16,
          }}>
          {pages.map((page, index) => (
            <View
              key={page.key}
              style={{
                backgroundColor:
                  index === pageIndex ? colors.primary : glass.borderStrong,
                borderRadius: 999,
                flex: 1,
                height: 3.5,
                opacity: index < pageIndex ? 0.65 : 1,
              }}
            />
          ))}
        </View>

        {/* Branded Studio Header + Close Button */}
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 10,
            paddingHorizontal: 16,
          }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderColor: glass.border,
              borderRadius: 999,
              borderWidth: 1,
              flexDirection: 'row',
              gap: 7,
              paddingHorizontal: 12,
              paddingVertical: 5,
            }}>
            <MaterialCommunityIcons
              name="compass-outline"
              size={15}
              color={colors.primary}
            />
            <AppText
              role="labelSmall"
              style={{
                color: colors.onSurface,
                fontWeight: '700',
                letterSpacing: 0.9,
              }}>
              AAK EXPLORE
            </AppText>
            <AppText
              role="labelSmall"
              style={{color: colors.onSurfaceVariant}}>
              {`${pageIndex + 1}/${pages.length}`}
            </AppText>
          </View>

          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel="Close story"
            hasTVPreferredFocus={isTV}
            borderRadius={18}
            focusScale={1.08}
            onPress={onClose}
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderColor: glass.border,
              borderRadius: 18,
              borderWidth: 1,
              height: 36,
              justifyContent: 'center',
              width: 36,
            }}>
            <MaterialCommunityIcons
              name="close"
              size={20}
              color={colors.onSurface}
            />
          </TVFocusable>
        </View>

        {/* Interactive Chapter Switcher Pills */}
        {pages.length > 1 ? (
          <ScrollView
            ref={chapterScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              gap: 8,
              paddingHorizontal: 16,
              paddingTop: 10,
            }}>
            {pages.map((page, index) => {
              const active = index === pageIndex;
              return (
                <TVFocusable
                  key={page.key}
                  accessibilityRole="tab"
                  accessibilityState={{selected: active}}
                  accessibilityLabel={page.title}
                  borderRadius={999}
                  focusScale={1.04}
                  onPress={() => {
                    onInteract?.();
                    goToPage(index);
                  }}
                  style={{
                    alignItems: 'center',
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceContainerLow,
                    borderColor: active ? colors.primary : glass.border,
                    borderRadius: 999,
                    borderWidth: 1,
                    flexDirection: 'row',
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                  }}>
                  <MaterialCommunityIcons
                    name={page.icon}
                    size={15}
                    color={active ? colors.onPrimary : colors.primary}
                  />
                  <AppText
                    role="labelMediumEmphasized"
                    numberOfLines={1}
                    style={{
                      color: active ? colors.onPrimary : colors.onSurface,
                    }}>
                    {page.title}
                  </AppText>
                </TVFocusable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* TV On-Screen Navigation Controls */}
      {isTV && pageIndex > 0 && (
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel="Previous story page"
          borderRadius={24}
          focusScale={1.15}
          onPress={() => goToPage(pageIndex - 1)}
          style={{
            position: 'absolute',
            left: 16,
            top: '50%',
            marginTop: -24,
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: glass.artworkButtonFill,
            borderWidth: 1,
            borderColor: glass.artworkBorder,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 90,
          }}>
          <MaterialCommunityIcons
            name="chevron-left"
            size={32}
            color="#F4F2ED"
          />
        </TVFocusable>
      )}

      {isTV && pageIndex < pages.length - 1 && (
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel="Next story page"
          borderRadius={24}
          focusScale={1.15}
          onPress={() => goToPage(pageIndex + 1)}
          style={{
            position: 'absolute',
            right: 16,
            top: '50%',
            marginTop: -24,
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: glass.artworkButtonFill,
            borderWidth: 1,
            borderColor: glass.artworkBorder,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 90,
          }}>
          <MaterialCommunityIcons
            name="chevron-right"
            size={32}
            color="#F4F2ED"
          />
        </TVFocusable>
      )}

      {/* TV Navigation Hint */}
      {isTV && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: insetsBottom + 12,
            alignSelf: 'center',
            backgroundColor: glass.fillStrong,
            borderRadius: 16,
            paddingHorizontal: 16,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: glass.border,
          }}>
          <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
            ◀ / ▶ Explore Chapter • ▲ / ▼ Scroll • Back Close
          </AppText>
        </View>
      )}
    </>
  );
};

export default StoryControls;
