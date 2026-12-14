import {normalizeContentTags} from '../../../lib/contentTags';
import {fitArtworkSize} from '../../../lib/artworkLayout';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, Image, Pressable, View, findNodeHandle, useWindowDimensions} from 'react-native';
import useAmbientStore from '../../../lib/zustand/ambientStore';
import useThemeStore from '../../../lib/zustand/themeStore';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {SmoothCrossfadeGradient} from '../../../components/ui/SmoothCrossfadeGradient';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from '../../../components/ui/LiquidGlassBackdrop';
import {
  getThemeFromColors,
  resolveAmbientAtmosphere,
  resolveAmbientSeamColor,
  withHexAlpha,
} from '../../../theme/tokens';
import SkeletonLoader from '../../../components/Skeleton';
import AppText from '../../../components/ui/Text';
import SynopsisText from './SynopsisText';
import {isTV} from '../../../lib/tv';
import useTVNavigationStore from '../../../lib/zustand/tvNavigationStore';

interface ContentOverviewProps {
  ambientPrimary?: string;
  ambientSecondary?: string;
  backgroundImage?: string;
  backdropReady?: boolean;
  backdropPosterLike?: boolean;
  /** Sharp artwork fitted at its original ratio over the toned backdrop. */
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

  if (isTV) {
    return (
      <TVFocusable
        ref={focusRef}
        onLayout={onLayout}
        onFocus={() => {
          if (focusRef?.current) {
            const handle = findNodeHandle(focusRef.current);
            if (handle) useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
          }
        }}
        hasTVPreferredFocus={preferredFocus}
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
  }

  return (
    <Pressable
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{color: 'rgba(255, 255, 255, 0.22)', borderless: true}}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: glass.artworkButtonFill,
        borderColor: glass.artworkBorder,
        borderRadius: 22,
        borderWidth: 1,
        height: 44,
        justifyContent: 'center',
        overflow: 'hidden',
        width: 44,
      }}>
      <MaterialCommunityIcons name={icon} size={24} color="#F4F2ED" />
    </Pressable>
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
  const {isDark} = getThemeFromColors(colors);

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
        backgroundColor: 'transparent',
        borderColor: getLiquidGlassBorderColor(isDark),
        borderRadius: 16,
        borderWidth: StyleSheet.hairlineWidth,
        flex: 1,
        justifyContent: 'center',
        marginHorizontal: 4,
        minHeight: 72,
        overflow: 'hidden',
        paddingHorizontal: 6,
        paddingVertical: 10,
      }}>
      <LiquidGlassBackdrop variant="card" isDark={isDark} topRimInset={12} />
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
  const {isDark} = getThemeFromColors(colors);

  return (
    <View
      style={{
        backgroundColor: 'transparent',
        borderColor: getLiquidGlassBorderColor(isDark),
        borderRadius: 10,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
        paddingHorizontal: 9,
        paddingVertical: 5,
      }}>
      <LiquidGlassBackdrop variant="pill" isDark={isDark} topRimInset={8} />
      <AppText
        role="labelMediumEmphasized"
        style={{color: colors.primary, paddingHorizontal: 2}}>
        {label}
      </AppText>
    </View>
  );
};

const ContentOverview = ({
  ambientPrimary,
  ambientSecondary,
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
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const artworkTop = (isTV ? 42 : insets.top + 12) + 8;
  const artworkSize = fitArtworkSize(headerPosterAspectRatio ?? 2 / 3, screenWidth - 48, 340 - artworkTop - 20);
  const colors = useM3Colors();
  const {colorScheme, glass, isDark} = getThemeFromColors(colors);
  const seed = useThemeStore(state =>
    state.source === 'custom' ? state.primary : undefined,
  );
  const artworkPrimary = useAmbientStore(state => state.artworkPrimary);
  const artworkSecondary = useAmbientStore(state => state.artworkSecondary);
  const seamColor = useMemo(() => {
    const atmosphere = resolveAmbientAtmosphere(
      colorScheme,
      seed,
      ambientPrimary || artworkPrimary,
      ambientSecondary || colors.secondary || artworkSecondary,
    );
    const ratio = screenHeight > 0 ? Math.min(0.55, 340 / screenHeight) : 0.38;
    return resolveAmbientSeamColor(atmosphere, isDark, ratio);
  }, [
    colorScheme,
    seed,
    ambientPrimary,
    artworkPrimary,
    ambientSecondary,
    colors.secondary,
    artworkSecondary,
    isDark,
    screenHeight,
  ]);
  const [logoFailed, setLogoFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const metadata = useMemo(
    () =>
      normalizeContentTags([year, runtime, ...(genres ?? []), ...(tags ?? [])])
        .slice(0, 6),
    [genres, runtime, tags, year],
  );
  const normalizedRating = rating?.replace(/\s*\/\s*10$/i, '').trim();

  useEffect(() => {
    setLogoFailed(false);
    setLogoLoaded(false);
  }, [logo]);

  return (
    <View style={{overflow: 'visible'}}>
      <View
        style={{
          height: 340,
          overflow: 'hidden',
          width: '100%',
        }}>
        {backgroundImage ? (
          <Image
            source={{uri: backgroundImage}}
            resizeMode="cover"
            resizeMethod="resize"
            style={{
              height: 340,
              left: 0,
              opacity: !backdropReady ? 0.55 : backdropPosterLike ? 0.35 : 1,
              position: 'absolute',
              right: 0,
              top: 0,
              width: '100%',
            }}
          />
        ) : null}
        <SmoothCrossfadeGradient
          colors={[
            glass.scrimTop,
            withHexAlpha(seamColor, isDark ? 0.14 : 0.08),
            withHexAlpha(seamColor, isDark ? 0.56 : 0.50),
            withHexAlpha(seamColor, isDark ? 0.88 : 0.86),
            seamColor,
          ]}
          locations={[0, 0.28, 0.56, 0.82, 1]}
          durationMs={1500}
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
                borderColor: colors.outlineVariant,
                backgroundColor: colors.surfaceContainer,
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

      <SmoothCrossfadeGradient
        pointerEvents="none"
        colors={[
          seamColor,
          withHexAlpha(seamColor, 0.52),
          withHexAlpha(seamColor, 0),
        ]}
        locations={[0, 0.44, 1]}
        durationMs={1500}
        style={{
          height: 56,
          left: 0,
          position: 'absolute',
          right: 0,
          top: 339,
        }}
      />

      <View style={{backgroundColor: 'transparent', paddingHorizontal: 20}}>
        <View
          style={{
            alignItems: 'flex-end',
            flexDirection: 'row',
            gap: 16,
            justifyContent: 'space-between',
          }}>
          <View style={{flex: 1, minWidth: 0, justifyContent: 'flex-end'}}>
            {isLoading ? (
              <SkeletonLoader show height={38} width={190} marginVertical={0} />
            ) : (
              <View style={{minHeight: logo && !logoFailed ? 64 : undefined, justifyContent: 'flex-end'}}>
                <AppText
                  role="headlineMediumEmphasized"
                  numberOfLines={2}
                  style={{
                    color: colors.onBackground,
                    opacity: logo && !logoFailed && logoLoaded ? 0 : 1,
                  }}>
                  {title || 'Unknown title'}
                </AppText>
                {logo && !logoFailed ? (
                  <Image
                    source={{uri: logo}}
                    onLoad={() => setLogoLoaded(true)}
                    onError={() => setLogoFailed(true)}
                    resizeMode="contain"
                    resizeMethod="resize"
                    style={{
                      bottom: 0,
                      height: 64,
                      left: 0,
                      opacity: logoLoaded ? 1 : 0,
                      position: 'absolute',
                      width: 220,
                    }}
                  />
                ) : null}
              </View>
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
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              flexWrap: 'wrap',
              flex: 1,
              gap: 8,
            }}>
            <AppText
              role="titleLargeEmphasized"
              style={{color: colors.onBackground, marginRight: 2}}>
              Synopsis
            </AppText>
            <View
              style={{
                backgroundColor: 'transparent',
                borderColor: getLiquidGlassBorderColor(isDark),
                borderRadius: 999,
                borderWidth: StyleSheet.hairlineWidth,
                overflow: 'hidden',
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}>
              <LiquidGlassBackdrop variant="pill" isDark={isDark} topRimInset={8} />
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
                  backgroundColor: 'transparent',
                  borderColor: getLiquidGlassBorderColor(isDark),
                  borderRadius: 999,
                  borderWidth: StyleSheet.hairlineWidth,
                  overflow: 'hidden',
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                }}>
                <LiquidGlassBackdrop variant="pill" isDark={isDark} topRimInset={8} />
                <AppText
                  role="labelSmall"
                  numberOfLines={1}
                  style={{color: colors.onSurfaceVariant, paddingHorizontal: 1.5}}>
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
          {isTV ? (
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
                  : colors.surfaceContainerHigh,
                borderColor: inLibrary ? colors.primary : colors.outlineVariant,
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
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={inLibrary ? 'Saved in Library' : 'Save to Library'}
              accessibilityState={{selected: inLibrary}}
              android_ripple={{
                color: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.10)',
                borderless: false,
              }}
              onPress={onToggleLibrary}
              style={{
                alignItems: 'center',
                backgroundColor: inLibrary
                  ? colors.secondaryContainer
                  : colors.surfaceContainerHigh,
                borderRadius: 16,
                flexDirection: 'row',
                gap: 8,
                justifyContent: 'center',
                minHeight: 54,
                overflow: 'hidden',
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
            </Pressable>
          )}

          {onOpenStory ? (
            isTV ? (
              <TVFocusable
                ref={exploreRef}
                onFocus={() => {
                  if (exploreRef?.current) {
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
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Explore"
                android_ripple={{
                  color: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)',
                  borderless: false,
                }}
                onPress={onOpenStory}
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.primaryContainer,
                  borderRadius: 16,
                  flex: 1,
                  flexDirection: 'row',
                  gap: 10,
                  justifyContent: 'space-between',
                  minHeight: 54,
                  overflow: 'hidden',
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
                      opacity: 0.82,
                    }}>
                    Cast, reviews & facts
                  </AppText>
                </View>
                <MaterialCommunityIcons
                  name="arrow-top-right"
                  size={18}
                  color={colors.onPrimaryContainer}
                />
              </Pressable>
            )
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default ContentOverview;
