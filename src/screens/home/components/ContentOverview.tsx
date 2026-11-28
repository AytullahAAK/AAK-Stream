import {normalizeContentTags} from '../../../lib/contentTags';
import {fitArtworkSize} from '../../../lib/artworkLayout';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useMemo, useState} from 'react';
import {Image, View, findNodeHandle, useWindowDimensions} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../../theme/tokens';
import SkeletonLoader from '../../../components/Skeleton';
import AppText from '../../../components/ui/Text';
import SynopsisText from './SynopsisText';
import {isTV} from '../../../lib/tv';
import useTVNavigationStore from '../../../lib/zustand/tvNavigationStore';

interface ContentOverviewProps {
  backgroundImage?: string;
  backdropReady?: boolean;
  backdropPosterLike?: boolean;
  /** Sharp artwork fitted at its original ratio over the blurred backdrop. */
  headerPoster?: string;
  headerPosterAspectRatio?: number;
  genres?: string[];
  inLibrary: boolean;
  isLoading: boolean;
  logo?: string;
  metadataSourceLabel?: string;
  onBack: () => void;
  onOpenMenu?: () => void;
  backButtonRef?: React.RefObject<View | null>;
  onBackButtonLayout?: () => void;
  onOpenStory?: () => void;
  exploreRef?: React.RefObject<View | null>;
  onSearchTitle: () => void;
  onToggleLibrary: () => void;
  onToggleSynopsis: () => void;
  providerName: string;
  rating?: string;
  readMore: boolean;
  runtime?: string;
  synopsis: string;
  synopsisLoading: boolean;
  tags?: string[];
  title?: string;
  year?: string;
}

import {TVFocusable} from '../../../components/tv';

const HeaderIconButton = ({
  icon,
  label,
  onPress,
  focusRef,
  onLayout,
  preferredFocus = true,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  focusRef?: React.RefObject<View | null>;
  onLayout?: () => void;
  preferredFocus?: boolean;
}) => {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);

  return (
    <TVFocusable
      ref={focusRef}
      onLayout={onLayout}
      onFocus={() => {
        if (isTV && focusRef?.current) {
          const handle = findNodeHandle(focusRef.current);
          if (handle) useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
        }
      }}
      hasTVPreferredFocus={isTV && preferredFocus}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: glass.artworkButtonFill,
        borderColor: glass.artworkBorder,
        borderRadius: 22,
        borderWidth: 1,
        height: 44,
        justifyContent: 'center',
        width: 44,
      }}>
      <MaterialCommunityIcons name={icon} size={24} color="#F4F2ED" />
    </TVFocusable>
  );
};

const InfoAction = ({
  icon,
  label,
  onPress,
  focusRef,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  focusRef?: React.RefObject<View | null>;
}) => {
  const colors = useM3Colors();

  return (
    <TVFocusable
      ref={focusRef}
      onFocus={() => {
        if (isTV && focusRef?.current) {
          const handle = findNodeHandle(focusRef.current);
          if (handle) {
            useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
          }
        }
      }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: colors.surfaceContainerLow,
        borderColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: 16,
        borderWidth: 1,
        flex: 1,
        justifyContent: 'center',
        marginHorizontal: 4,
        minHeight: 72,
        paddingHorizontal: 6,
        paddingVertical: 10,
      }}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.primary} />
      <AppText
        role="labelMediumEmphasized"
        numberOfLines={2}
        style={{
          color: colors.onSurfaceVariant,
          marginTop: 7,
          textAlign: 'center',
        }}>
        {label}
      </AppText>
    </TVFocusable>
  );
};

const CompactChip = ({label}: {label: string}) => {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);

  return (
    <View
      style={{
        backgroundColor: colors.surfaceContainerHigh,
        borderColor: glass.border,
        borderRadius: 10,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}>
      <AppText role="labelMediumEmphasized" style={{color: colors.primary}}>
        {label}
      </AppText>
    </View>
  );
};

const ContentOverview = ({
  backgroundImage,
  backdropReady = true,
  backdropPosterLike = false,
  headerPoster,
  headerPosterAspectRatio,
  genres,
  inLibrary,
  isLoading,
  logo,
  metadataSourceLabel,
  onBack,
  onOpenMenu,
  backButtonRef,
  onBackButtonLayout,
  onOpenStory,
  exploreRef,
  onToggleLibrary,
  onToggleSynopsis,
  providerName,
  rating,
  readMore,
  runtime,
  synopsis,
  synopsisLoading,
  tags,
  title,
  year,
}: ContentOverviewProps) => {
  const insets = useSafeAreaInsets();
  const {width: screenWidth} = useWindowDimensions();
  const artworkTop = (isTV ? 42 : insets.top + 12) + 8;
  const artworkSize = fitArtworkSize(headerPosterAspectRatio ?? 2 / 3, screenWidth - 48, 340 - artworkTop - 20);
  const colors = useM3Colors();
  const {glass, isDark} = getThemeFromColors(colors);
  const [logoFailed, setLogoFailed] = useState(false);
  const metadata = useMemo(
    () =>
      normalizeContentTags([year, runtime, ...(genres ?? []), ...(tags ?? [])])
        .slice(0, 6),
    [genres, runtime, tags, year],
  );
  const normalizedRating = rating?.replace(/\s*\/\s*10$/i, '').trim();

  useEffect(() => {
    setLogoFailed(false);
  }, [logo]);

  return (
    <View>
      <View
        style={{
          height: 340,
          overflow: 'hidden',
          width: '100%',
        }}>
        {backdropReady && backgroundImage ? (
          <Image
            source={{uri: backgroundImage}}
            resizeMode="cover"
            resizeMethod="resize"
            blurRadius={backdropPosterLike ? 18 : 0}
            style={{
              height: 340,
              left: 0,
              opacity: backdropPosterLike ? 0.75 : 1,
              position: 'absolute',
              right: 0,
              top: 0,
              width: '100%',
            }}
          />
        ) : null}
        <LinearGradient
          colors={[
            glass.scrimTop,
            isDark ? 'rgba(15, 19, 28, 0.34)' : 'rgba(239, 233, 223, 0.30)',
            colors.background,
          ]}
          locations={[0, 0.56, 1]}
          style={{
            height: 340,
            left: 0,
            position: 'absolute',
            right: 0,
            top: 0,
          }}
        />

        {headerPoster ? (
          <View
            pointerEvents="none"
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              bottom: 20,
              left: 0,
              position: 'absolute',
              right: 0,
              top: artworkTop,
            }}>
            <View
              style={{
                width: artworkSize.width,
                height: artworkSize.height,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: glass.artworkBorder,
                elevation: 12,
                overflow: 'hidden',
              }}>
              <Image
                source={{uri: headerPoster}}
                resizeMode="contain"
                resizeMethod="resize"
                style={{height: '100%', width: '100%'}}
              />
            </View>
          </View>
        ) : null}

        {onOpenMenu && (
          <View style={{position: 'absolute', right: 18, top: isTV ? 42 : insets.top + 12, zIndex: 2}}>
            <HeaderIconButton icon="dots-vertical" label="More options" onPress={onOpenMenu} preferredFocus={false} />
          </View>
        )}
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            left: 12,
            position: 'absolute',
            top: isTV ? 42 : insets.top + 12,
          }}>
          <HeaderIconButton
            focusRef={backButtonRef}
            onLayout={onBackButtonLayout}
            icon="arrow-left"
            label="Go back"
            onPress={onBack}
          />
        </View>
      </View>

      <View style={{backgroundColor: 'transparent', paddingHorizontal: 20}}>
        <LinearGradient
          pointerEvents="none"
          colors={[
            colors.background,
            colors.background.startsWith('#') && colors.background.length === 7
              ? `${colors.background}00`
              : isDark
                ? 'rgba(15, 19, 28, 0)'
                : 'rgba(239, 233, 223, 0)',
          ]}
          style={{
            height: 140,
            left: 0,
            position: 'absolute',
            right: 0,
            top: 0,
          }}
        />
        <View
          style={{
            alignItems: 'flex-end',
            flexDirection: 'row',
            gap: 16,
            justifyContent: 'space-between',
          }}>
          <View style={{flex: 1, minWidth: 0}}>
            {isLoading ? (
              <SkeletonLoader show height={38} width={190} marginVertical={0} />
            ) : logo && !logoFailed ? (
              <Image
                source={{uri: logo}}
                onError={() => setLogoFailed(true)}
                resizeMode="contain"
                resizeMethod="resize"
                style={{height: 64, width: 220}}
              />
            ) : (
              <AppText
                role="headlineMediumEmphasized"
                numberOfLines={2}
                style={{color: colors.onBackground}}>
                {title || 'Unknown title'}
              </AppText>
            )}
          </View>
          {normalizedRating ? (
            <View
              style={{
                alignItems: 'baseline',
                flexDirection: 'row',
                paddingBottom: 4,
              }}>
              <AppText
                role="headlineMediumEmphasized"
                style={{color: colors.onBackground}}>
                {normalizedRating}
              </AppText>
              <AppText
                role="titleMediumEmphasized"
                style={{color: colors.onSurfaceVariant}}>
                /10
              </AppText>
            </View>
          ) : null}
        </View>

        {metadata.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 7,
              marginTop: 16,
            }}>
            {metadata.map(item => (
              <CompactChip key={item} label={item} />
            ))}
          </View>
        ) : null}

        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 20,
          }}>
          <View style={{alignItems: 'center', flexDirection: 'row', flex: 1}}>
            <AppText
              role="titleLargeEmphasized"
              style={{color: colors.onBackground, marginRight: 10}}>
              Synopsis
            </AppText>
            <View
              style={{
                backgroundColor: colors.surfaceContainerHigh,
                borderColor: colors.outlineVariant,
                borderRadius: 999,
                borderWidth: 1,
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}>
              <AppText
                role="labelMediumEmphasized"
                numberOfLines={1}
                style={{color: colors.primary}}>
                {providerName}
              </AppText>
            </View>
            {metadataSourceLabel ? (
              <View
                style={{
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: glass.border,
                  borderRadius: 999,
                  borderWidth: 1,
                  marginLeft: 6,
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                }}>
                <AppText
                  role="labelSmall"
                  numberOfLines={1}
                  style={{color: colors.onSurfaceVariant, fontWeight: '600'}}>
                  {metadataSourceLabel}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        {synopsisLoading ? (
          <View style={{gap: 7, marginTop: 12}}>
            <SkeletonLoader show height={18} width="100%" marginVertical={0} />
            <SkeletonLoader show height={18} width="94%" marginVertical={0} />
            <SkeletonLoader show height={18} width="72%" marginVertical={0} />
          </View>
        ) : (
          <SynopsisText
            synopsis={synopsis}
            expanded={readMore}
            onToggle={onToggleSynopsis}
          />
        )}

        <View
          style={{
            alignItems: 'stretch',
            flexDirection: 'row',
            gap: 10,
            marginTop: 18,
          }}>
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel={inLibrary ? 'Saved in Library' : 'Save to Library'}
            accessibilityState={{selected: inLibrary}}
            focusScale={1.03}
            borderRadius={16}
            onPress={onToggleLibrary}
            style={{
              alignItems: 'center',
              backgroundColor: inLibrary
                ? colors.secondaryContainer
                : colors.surfaceContainerLow,
              borderColor: inLibrary ? colors.primary : glass.border,
              borderRadius: 16,
              borderWidth: 1,
              flexDirection: 'row',
              gap: 8,
              justifyContent: 'center',
              minHeight: 54,
              paddingHorizontal: 18,
              paddingVertical: 12,
            }}>
            <MaterialCommunityIcons
              name={inLibrary ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={inLibrary ? colors.primary : colors.onSurface}
            />
            <AppText
              role="labelLargeEmphasized"
              style={{
                color: inLibrary
                  ? colors.onSecondaryContainer
                  : colors.onSurface,
              }}>
              {inLibrary ? 'Saved' : 'Save'}
            </AppText>
          </TVFocusable>

          {onOpenStory ? (
            <TVFocusable
              ref={exploreRef}
              onFocus={() => {
                if (isTV && exploreRef?.current) {
                  const handle = findNodeHandle(exploreRef.current);
                  if (handle) {
                    useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
                  }
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Explore"
              focusScale={1.02}
              borderRadius={18}
              onPress={onOpenStory}
              style={{
                alignItems: 'center',
                backgroundColor: colors.primaryContainer,
                borderColor: glass.borderStrong,
                borderRadius: 18,
                borderWidth: 1,
                flex: 1,
                flexDirection: 'row',
                gap: 10,
                justifyContent: 'space-between',
                minHeight: 54,
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}>
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.primary,
                  borderRadius: 12,
                  height: 34,
                  justifyContent: 'center',
                  width: 34,
                }}>
                <MaterialCommunityIcons
                  name="compass-outline"
                  size={19}
                  color={colors.onPrimary}
                />
              </View>
              <View style={{flex: 1, minWidth: 0}}>
                <AppText
                  role="labelLargeEmphasized"
                  numberOfLines={1}
                  style={{color: colors.onPrimaryContainer}}>
                  Explore
                </AppText>
                <AppText
                  role="labelSmall"
                  numberOfLines={1}
                  style={{
                    color: colors.onPrimaryContainer,
                    opacity: 0.78,
                  }}>
                  Cast, reviews & facts
                </AppText>
              </View>
              <MaterialCommunityIcons
                name="arrow-top-right"
                size={18}
                color={colors.onPrimaryContainer}
              />
            </TVFocusable>
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default ContentOverview;
