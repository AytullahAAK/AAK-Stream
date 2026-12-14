import {NavigationContext} from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {Image, Platform, Pressable, StyleSheet, TouchableOpacity, View} from 'react-native';
import type {CardPresentationVariant} from '../lib/home/sectionPresentation';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {getViewportUiScale} from '../lib/layout/responsive';
import AppText from './ui/Text';
import {rippleColor} from './ui/rippleColor';
import {isTV} from '../lib/tv/constants';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import {useTVRemote} from '../lib/tv/useTVRemote';
import {
  useSafeIsNavFocused,
  useTVNavFocusMemory,
} from '../lib/tv/useTVNavFocusMemory';

export const parseAspectRatio = (
  ratio?: number | string,
  fallback: number = 2 / 3,
): number => {
  if (typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0) {
    return ratio;
  }
  if (typeof ratio === 'string') {
    const trimmed = ratio.trim();
    if (trimmed.includes(':')) {
      const [w, h] = trimmed.split(':').map(Number);
      if (w > 0 && h > 0) return w / h;
    }
    if (trimmed.includes('/')) {
      const [w, h] = trimmed.split('/').map(Number);
      if (w > 0 && h > 0) return w / h;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return fallback;
};

export const getResponsiveCardWidth = (
  windowWidth?: number,
  aspectRatio?: number | string,
): number => {
  const ratio = parseAspectRatio(aspectRatio, 2 / 3);
  const scale =
    typeof windowWidth === 'number' && windowWidth > 0
      ? getViewportUiScale(windowWidth, windowWidth * 2)
      : 1;
  if (ratio > 1.2) return Math.round(220 * scale);
  if (ratio > 0.85) return Math.round(150 * scale);
  return Math.round(124 * scale);
};

interface MediaPosterCardProps {
  title: string;
  poster?: string;
  width: number;
  subtitle?: string;
  badge?: number | string;
  rank?: number;
  variant?: CardPresentationVariant;
  aspectRatio?: number | string;
  borderRadius?: number;
  tag?: string;
  cornerTag?: string;
  titleLines?: number;
  selected?: boolean;
  selectionMode?: boolean;
  hasTVPreferredFocus?: boolean;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  onPress: () => void;
  onLongPress?: () => void;
  onTouchRelease?: () => void;
  onFocus?: () => void;
  onLayout?: (event: any) => void;
}

// TV boxes have little GPU headroom, and a row of cards entering at once
// competes with D-pad focus animations. Cards appear without a transition there.

// Native opacity feedback avoids rerendering poster contents on every phone press.
const MobilePosterTouchable = React.forwardRef<
  View,
  React.ComponentProps<typeof Pressable> & {rippleSurfaceColor?: string}
>(({style, children, delayLongPress, rippleSurfaceColor: _rippleSurfaceColor, ...props}, ref) => {
  const baseStyle =
    typeof style === 'function' ? style({pressed: false, focused: false}) : style;
  return (
    <TouchableOpacity
      {...(props as React.ComponentProps<typeof TouchableOpacity>)}
      delayLongPress={delayLongPress ?? undefined}
      ref={ref as any}
      activeOpacity={0.82}
      style={baseStyle}>
      {typeof children === 'function' ? children({pressed: false, focused: false}) : children}
    </TouchableOpacity>
  );
});
const PosterTouchable = isTV ? Pressable : MobilePosterTouchable;

const MediaPosterCardBase = React.forwardRef<View, MediaPosterCardProps>(
  (
    {
      title,
      poster,
      width,
      subtitle,
      badge,
      rank,
      variant = 'poster',
      aspectRatio,
      borderRadius,
      tag,
      cornerTag,
      titleLines,
      selected = false,
      selectionMode = false,
      hasTVPreferredFocus = false,
      nextFocusUp,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      onPress,
      onLongPress,
      onTouchRelease,
      onFocus,
      onLayout,
    },
    ref,
  ) => {
    const colors = useM3Colors();
    const {glass, isDark} = getThemeFromColors(colors);

    const navigation = React.useContext(NavigationContext);
    const isNavFocused = useSafeIsNavFocused();
    const isCurrentlyFocusable = isNavFocused;
    const pressableRef = React.useRef<View>(null);
    React.useImperativeHandle(ref, () => pressableRef.current as View);
    const {
      preferredFocus,
      onFocus: rememberFocus,
      onBlur: forgetFocus,
    } = useTVNavFocusMemory({
      ref: pressableRef,
      isNavFocused,
      hasTVPreferredFocus,
    });
    const [isFocused, setIsFocused] = React.useState(false);
    const activeAspectRatio = parseAspectRatio(
      aspectRatio,
      variant === 'landscape' ? 16 / 10 : variant === 'framed' ? 0.78 : 2 / 3,
    );
    const defaultRadius =
      variant === 'sculpted'
        ? 22
        : variant === 'framed' || variant === 'ranked' || variant === 'landscape'
          ? 18
          : 16;
    const activeBorderRadius =
      typeof borderRadius === 'number' && borderRadius >= 0
        ? borderRadius
        : defaultRadius;
    const activeTag = cornerTag || tag;
    const isFramed = variant === 'framed';
    const isLandscape = variant === 'landscape';
    const isRanked = variant === 'ranked';
    const isSculpted = variant === 'sculpted';
    const resolvedTitleLines = titleLines ?? (isFramed || isLandscape ? 1 : 2);
    const focusBorderColor = useTVFocusBorderColor();

    React.useEffect(() => {
      if (!isNavFocused && isFocused) {
        setIsFocused(false);
      }
    }, [isNavFocused, isFocused]);

    const lastPressTime = React.useRef<number>(0);
    const handlePress = React.useCallback(() => {
      if (!isCurrentlyFocusable || navigation?.isFocused() === false) return;
      const now = Date.now();
      if (now - lastPressTime.current < 300) return;
      lastPressTime.current = now;
      onPress();
    }, [isCurrentlyFocusable, onPress, navigation]);

    // A long select can reach both Pressable.onLongPress and the remote
    // listener. Run once, or selection toggles on and straight back off.
    const lastLongPressTime = React.useRef<number>(0);
    const handleLongPress = React.useCallback(() => {
      if (!onLongPress || !isCurrentlyFocusable || navigation?.isFocused() === false) return;
      const now = Date.now();
      if (now - lastLongPressTime.current < 800) return;
      lastLongPressTime.current = now;
      onLongPress();
    }, [onLongPress, isCurrentlyFocusable, navigation]);

    useTVRemote(
      evt => {
        if (!isFocused || !isCurrentlyFocusable) return;
        if (
          (evt.eventType === 'longSelect' || evt.eventType === 'menu') &&
          onLongPress &&
          (evt.eventKeyAction === undefined || evt.eventKeyAction === 1)
        ) {
          handleLongPress();
        }
      },
      isTV && isFocused && isCurrentlyFocusable,
    );

    return (
      <View
        onTouchEnd={onTouchRelease}
        onTouchCancel={onTouchRelease}
        style={{
          width,
          paddingVertical: 6,
          overflow: 'visible',
          zIndex: isFocused ? 999 : 1,
        }}>
        <PosterTouchable
          ref={pressableRef as any}
          onLayout={onLayout}
          accessibilityRole="button"
          accessibilityLabel={title}
          {...(!isTV ? {rippleSurfaceColor: colors?.onSurface} : null)}
          focusable={isCurrentlyFocusable}
          isTVSelectable={isCurrentlyFocusable}
          hasTVPreferredFocus={preferredFocus}
          nextFocusUp={nextFocusUp ?? undefined}
          nextFocusDown={nextFocusDown ?? undefined}
          nextFocusLeft={nextFocusLeft ?? undefined}
          nextFocusRight={nextFocusRight ?? undefined}
          onFocus={() => {
            if (isCurrentlyFocusable) {
              setIsFocused(true);
              rememberFocus();
              onFocus?.();
            }
          }}
          onBlur={() => {
            setIsFocused(false);
            forgetFocus();
          }}
          onPress={isCurrentlyFocusable ? handlePress : undefined}
          onLongPress={
            isCurrentlyFocusable && onLongPress ? handleLongPress : undefined
          }
          delayLongPress={350}
          style={{
            borderRadius: activeBorderRadius + 4,
            backgroundColor: selected
              ? colors.primaryContainer
              : 'transparent',
            padding: selected ? 4 : 0,
            paddingBottom: selected ? 8 : 0,
            overflow: selected && !isTV ? 'hidden' : 'visible',
            transform: isTV ? [{scale: isFocused ? 1.05 : 1}] : undefined,
            zIndex: isFocused ? 999 : 1,
          }}>
          {({focused}: any) => {
            const activeFocused = isTV ? isFocused : focused || isFocused;
            const innerWidth = selected ? width - 8 : width;
            return (
              <>
                <View
                  style={{
                    backgroundColor: isFramed
                      ? colors.surfaceContainerLow
                      : colors.surfaceContainer,
                    borderRadius: activeBorderRadius,
                    overflow: 'hidden',
                    width: innerWidth,
                    position: 'relative',
                    borderWidth: selected
                      ? 2
                      : isSculpted || isFramed
                        ? 1
                        : StyleSheet.hairlineWidth,
                    borderColor: selected
                      ? colors.primary
                      : isSculpted
                        ? colors.outline
                        : colors.outlineVariant,
                  }}>
                  <View style={{position: 'relative', width: '100%'}}>
                    {badge != null ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 8,
                          left: 8,
                          backgroundColor: colors.primaryContainer,
                          borderRadius: Math.min(8, activeBorderRadius),
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          zIndex: 5,
                          borderWidth: 1,
                          borderColor: colors.outlineVariant,
                        }}>
                        <AppText
                          role="labelSmallEmphasized"
                          style={{
                            color: colors.onPrimaryContainer,
                            fontSize: 11,
                            paddingHorizontal: 1,
                          }}>
                          {badge}
                        </AppText>
                      </View>
                    ) : typeof rank === 'number' && rank > 0 ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 8,
                          left: 8,
                          backgroundColor: glass.artworkPillFill,
                          borderColor: glass.artworkBorder,
                          borderRadius: 10,
                          borderWidth: 1,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          zIndex: 5,
                        }}>
                        <AppText
                          role="labelSmallEmphasized"
                          style={{
                            color: '#F5F3EE',
                            fontSize: 11,
                            letterSpacing: 0.5,
                            paddingHorizontal: 1,
                          }}>
                          {String(rank).padStart(2, '0')}
                        </AppText>
                      </View>
                    ) : null}

                    {activeTag != null && activeTag.trim().length > 0 && !selectionMode ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          borderRadius: Math.min(8, activeBorderRadius),
                          overflow: 'hidden',
                          zIndex: 5,
                        }}>
                        <View
                          style={{
                            backgroundColor: glass.artworkPillFill,
                            borderColor: glass.artworkBorder,
                            borderRadius: Math.min(8, activeBorderRadius),
                            borderWidth: StyleSheet.hairlineWidth,
                            paddingHorizontal: 7,
                            paddingVertical: 2.5,
                          }}>
                          <AppText
                            role="labelSmallEmphasized"
                            style={{
                              color: '#F5F3EE',
                              fontWeight: '700',
                              fontSize: 10,
                              letterSpacing: 0.5,
                            }}>
                            {activeTag.trim().toUpperCase()}
                          </AppText>
                        </View>
                      </View>
                    ) : null}

                    {selectionMode ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          backgroundColor: selected
                            ? colors.primary
                            : glass.artworkButtonFill,
                          borderRadius: 12,
                          width: 22,
                          height: 22,
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 5,
                          borderWidth: 1,
                          borderColor: selected
                            ? colors.primary
                            : glass.artworkBorder,
                        }}>
                        {selected ? (
                          <MaterialCommunityIcons
                            name="check"
                            size={14}
                            color={colors.onPrimary}
                          />
                        ) : null}
                      </View>
                    ) : null}

                    {poster ? (
                      <Image
                        source={{uri: poster}}
                        resizeMode="cover"
                        // Decode at card size. Android otherwise decodes remote
                        // images at full resolution, which wastes memory and
                        // causes jank while scrolling on low-end phones and TVs.
                        resizeMethod="resize"
                        fadeDuration={0}
                        style={{
                          aspectRatio: activeAspectRatio,
                          width: '100%',
                        }}
                      />
                    ) : (
                      <View
                        style={{
                          alignItems: 'center',
                          aspectRatio: activeAspectRatio,
                          backgroundColor: colors.surfaceContainerHighest,
                          justifyContent: 'center',
                          width: innerWidth,
                        }}>
                        <AppText
                          role="headlineMediumEmphasized"
                          style={{color: colors.onSurfaceVariant}}>
                          {title.slice(0, 1).toUpperCase()}
                        </AppText>
                      </View>
                    )}

                    {poster && (isLandscape || isRanked || isSculpted) ? (
                      <View
                        pointerEvents="none"
                        style={{
                          backgroundColor: isLandscape
                            ? 'rgba(10, 12, 16, 0.68)'
                            : 'rgba(10, 12, 16, 0.22)',
                          bottom: 0,
                          height: isLandscape ? '52%' : '30%',
                          left: 0,
                          position: 'absolute',
                          right: 0,
                        }}
                      />
                    ) : null}

                    {isLandscape ? (
                      <View
                        style={{
                          bottom: 10,
                          left: 12,
                          position: 'absolute',
                          right: 12,
                          zIndex: 4,
                        }}>
                        <AppText
                          role="titleSmallEmphasized"
                          ellipsizeMode="tail"
                          numberOfLines={resolvedTitleLines}
                          style={{color: '#F7F5F0'}}>
                          {title}
                        </AppText>
                        {subtitle ? (
                          <AppText
                            role="labelSmall"
                            ellipsizeMode="tail"
                            numberOfLines={1}
                            style={{
                              color: 'rgba(244, 242, 237, 0.82)',
                              marginTop: 2,
                            }}>
                            {subtitle}
                          </AppText>
                        ) : null}
                      </View>
                    ) : null}
                  </View>

                  {activeFocused ? (
                    // Drawn over the poster, so focus does not resize the card.
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        borderRadius: activeBorderRadius,
                        borderWidth: 2.5,
                        borderColor: focusBorderColor,
                        zIndex: 10,
                      }}
                    />
                  ) : null}
                </View>

                {!isLandscape ? (
                  <>
                    <AppText
                      role={isRanked ? 'labelLargeEmphasized' : 'labelMediumEmphasized'}
                      ellipsizeMode="tail"
                      numberOfLines={resolvedTitleLines}
                      style={{
                        color: selected
                          ? colors.onPrimaryContainer
                          : colors.onSurface,
                        lineHeight: 17,
                        marginTop: selected ? 5 : 8,
                        marginHorizontal: selected ? 4 : 1,
                      }}>
                      {title}
                    </AppText>
                    {subtitle ? (
                      <AppText
                        role="labelSmall"
                        ellipsizeMode="tail"
                        numberOfLines={1}
                        style={{
                          color: selected
                            ? colors.onPrimaryContainer
                            : colors.onSurfaceVariant,
                          marginTop: 2,
                          marginHorizontal: selected ? 4 : 1,
                        }}>
                        {subtitle}
                      </AppText>
                    ) : null}
                  </>
                ) : null}
              </>
            );
          }}
        </PosterTouchable>
      </View>
    );
  },
);

const MediaPosterCard = React.memo(MediaPosterCardBase);

export default MediaPosterCard;
