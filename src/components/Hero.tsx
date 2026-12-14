import {normalizeContentTags} from '../lib/contentTags';
import {fitArtworkSize} from '../lib/artworkLayout';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {StatusBar} from 'expo-status-bar';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useWindowDimensions,
  AppState,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  findNodeHandle,
  Keyboard,
} from 'react-native';
import {extractImageAccent} from '../lib/imageAccent';
import {scheduleWhenIdle} from '../lib/performance/idleWork';
import {mixHex} from '../theme/seeds';
import useAmbientStore from '../lib/zustand/ambientStore';
import useThemeStore from '../lib/zustand/themeStore';
import {useOverlayStore} from '../lib/zustand/overlayStore';
import AmbientBackdrop from './AmbientBackdrop';
import {SmoothCrossfadeGradient} from './ui/SmoothCrossfadeGradient';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {HomeStackParamList} from '../App';
import {
  useArtworkShape,
  useHeroMetadata,
  useHeroRotation,
} from '../lib/hooks/useHomePageData';
import {useBrowsingProvider} from '../lib/hooks/useVisibleProviders';
import useHeroStore from '../lib/zustand/herostore';
import useWatchListStore, {type WatchList} from '../lib/zustand/watchListStore';
import useNavigationPreferencesStore from '../lib/zustand/navigationPreferencesStore';
import LibraryCollectionDialog from './library/LibraryCollectionDialog';
import {useM3Colors} from '../theme/M3PaletteContext';
import {
  getThemeFromColors,
  resolveAmbientAtmosphere,
  resolveAmbientSeamColor,
  withHexAlpha,
} from '../theme/tokens';
import {FONT_FAMILIES} from '../theme/typography';
import {
  getAdaptiveHeroHeight,
  getDeviceLayoutInfo,
} from '../lib/layout/responsive';
import AakBrandMark from './AakBrandMark';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from './ui/LiquidGlassBackdrop';
import {
  fetchIMDbSuggestions,
  type IMDbSuggestion,
} from '../lib/services/imdbSuggestions';
import {sanitizeSearchQuery} from '../lib/utils/helpers';
import SearchSuggestions from './search/SearchSuggestions';
import Button from './ui/Button';
import SearchField, {type SearchFieldRef} from './ui/SearchField';
import AppText from './ui/Text';
import {isTV} from '../lib/tv';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import AccountAvatarButton from './AccountAvatarButton';

interface HeroProps {
  isDrawerOpen: boolean;
  isAccountOpen?: boolean;
  isVisible?: boolean;
  paused?: boolean;
  onOpenDrawer: () => void;
  onOpenAccount?: () => void;
}

interface HeroSlideVisual {
  uri: string;
  posterLike: boolean;
}

const DEFAULT_HERO_HEIGHT = 485;
const HERO_GRADIENT_LOCATIONS = [0, 0.22, 0.50, 0.74, 0.90, 1];
const HERO_CONTENT_BOTTOM = 26;
const MIN_POSTER_HEIGHT = 118;

const useAppActive = () => {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
};

const HeroTopButton = React.forwardRef<
  View,
  {
    disabled?: boolean;
    filled?: boolean;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    iconColor: string;
    label: string;
    onPress: () => void;
    nextFocusDown?: number | null;
    nextFocusLeft?: number | null;
    nextFocusRight?: number | null;
    nextFocusUp?: number | null;
    hasTVPreferredFocus?: boolean;
    onLayout?: (event: any) => void;
  }
>(
  (
    {
      disabled = false,
      filled = false,
      icon,
      iconColor,
      label,
      onPress,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      nextFocusUp,
      hasTVPreferredFocus,
      onLayout,
    },
    ref,
  ) => {
    const focusBorderColor = useTVFocusBorderColor();
    const {glass} = getThemeFromColors(useM3Colors());

    if (isTV) {
      return (
        <TVFocusable
          ref={ref}
          onLayout={onLayout}
          accessibilityLabel={label}
          accessibilityRole="button"
          disabled={disabled}
          hasTVPreferredFocus={hasTVPreferredFocus}
          nextFocusDown={nextFocusDown}
          nextFocusLeft={nextFocusLeft}
          nextFocusRight={nextFocusRight}
          nextFocusUp={nextFocusUp}
          onPress={onPress}
          borderRadius={24}
          focusScale={1.18}
          focusBorderColor={focusBorderColor}
          style={{
            alignItems: 'center',
            backgroundColor: filled ? glass.artworkPillFill : glass.artworkButtonFill,
            borderColor: glass.artworkBorder,
            borderRadius: 24,
            borderWidth: 1,
            height: 48,
            justifyContent: 'center',
            opacity: disabled ? 0 : 1,
            width: 48,
          }}>
          {({focused}) => (
            <MaterialCommunityIcons
              name={icon}
              size={28}
              color={filled ? '#F4F2ED' : focused ? '#F4F2ED' : iconColor}
            />
          )}
        </TVFocusable>
      );
    }

    return (
      <Pressable
        ref={ref as any}
        onLayout={onLayout}
        accessibilityLabel={label}
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        android_ripple={{color: 'rgba(244, 242, 237, 0.08)', borderless: false}}
        style={{
          backgroundColor: filled ? glass.artworkPillFill : glass.artworkButtonFill,
          borderRadius: 22,
          borderColor: glass.artworkBorder,
          borderWidth: 1,
          alignItems: 'center',
          height: 44,
          justifyContent: 'center',
          opacity: disabled ? 0 : 1,
          overflow: 'hidden',
          width: 44,
        }}>
        <MaterialCommunityIcons
          name={icon}
          size={filled ? 23 : 24}
          color={filled ? '#F4F2ED' : iconColor}
        />
      </Pressable>
    );
  },
);

const Hero = memo(
  ({
    isDrawerOpen,
    isAccountOpen = false,
    isVisible = true,
    paused = false,
    onOpenDrawer,
    onOpenAccount,
  }: HeroProps) => {
    const colors = useM3Colors();
    const {colorScheme, isDark, glass} = getThemeFromColors(colors);
    const seed = useThemeStore(state =>
      state.source === 'custom' ? state.primary : undefined,
    );
    const ambientArtworkPrimary = useAmbientStore(state => state.artworkPrimary);
    const ambientArtworkSecondary = useAmbientStore(
      state => state.artworkSecondary,
    );
    const dynamicAmbientEnabled = settingsStorage.isDynamicInfoAccentEnabled();
    const reducedMotion = Boolean(useReducedMotion());
    const insets = useSafeAreaInsets();
    const [logoFailed, setLogoFailed] = useState(false);
    const [searchActive, setSearchActive] = useState(false);
    const [libraryItem, setLibraryItem] = useState<WatchList | null>(null);
    const [searchText, setSearchText] = useState('');
    const [suggestions, setSuggestions] = useState<IMDbSuggestion[]>([]);
    const searchFieldRef = useRef<SearchFieldRef>(null);
    const hamburgerRef = useRef<View>(null);
    const searchRef = useRef<View>(null);
    const watchNowRef = useRef<View>(null);

    const [hamburgerNode, setHamburgerNode] = useState<number | null>(null);
    const [searchNode, setSearchNode] = useState<number | null>(null);
    const [watchNowNode, setWatchNowNode] = useState<number | null>(null);

    const updateHamburgerNode = useCallback(() => {
      if (!isTV) return;
      if (hamburgerRef.current) {
        const handle = findNodeHandle(hamburgerRef.current);
        if (handle) setHamburgerNode(handle);
      }
    }, []);

    const updateSearchNode = useCallback(() => {
      if (!isTV) return;
      if (searchRef.current) {
        const handle = findNodeHandle(searchRef.current);
        if (handle) setSearchNode(handle);
      }
    }, []);

    const updateWatchNowNode = useCallback(() => {
      if (!isTV) return;
      if (watchNowRef.current) {
        const handle = findNodeHandle(watchNowRef.current);
        if (handle) setWatchNowNode(handle);
      }
    }, []);

    useEffect(() => {
      if (!isTV) return;
      const t = setTimeout(() => {
        updateHamburgerNode();
        updateSearchNode();
        updateWatchNowNode();
      }, 150);
      return () => clearTimeout(t);
    }, [
      updateHamburgerNode,
      updateSearchNode,
      updateWatchNowNode,
      isDrawerOpen,
    ]);

    const provider = useBrowsingProvider();
    const heroes = useHeroStore(state => state.heroes);
    const overlayPopupOpen = useOverlayStore(
      state => state.isProviderPopupOpen,
    );
    const isHeroInViewport = useOverlayStore(
      state => state.isHeroInViewport,
    );
    const effectiveDrawerOpen = isDrawerOpen || overlayPopupOpen;
    const isFocused = useIsFocused();
    const appActive = useAppActive();
    const {
      post: hero,
      activeIndex,
      readyLinks,
      step,
    } = useHeroRotation(
      heroes,
      provider.value,
      searchActive ||
        !!libraryItem ||
        effectiveDrawerOpen ||
        !isVisible ||
        !isHeroInViewport ||
        !isFocused ||
        !appActive ||
        paused,
    );
    const navigation =
      useNavigation<NativeStackNavigationProp<HomeStackParamList>>();

    // Horizontal swipe changes the hero smoothly via synchronized crossfade without spring bounce.
    const dragX = useSharedValue(0);
    const outgoingFade = useSharedValue(0);
    const slideFade = useSharedValue(1);
    const slideShift = useSharedValue(0);
    const contentOpacity = useSharedValue(1);
    const pendingDirectionRef = useRef<-1 | 0 | 1>(0);
    const pendingCrossfadeUriRef = useRef<string | null>(null);
    const crossfadeFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
      null,
    );
    const handleDirectionalStep = useCallback(
      (direction: 1 | -1) => {
        pendingDirectionRef.current = direction;
        step(direction);
      },
      [step],
    );
    const canSwipe = !isTV && readyLinks.length > 1;
    const swipeGesture = useMemo(
      () =>
        Gesture.Pan()
          .enabled(canSwipe)
          .activeOffsetX([-14, 14])
          .failOffsetY([-12, 12])
          .onUpdate(event => {
            dragX.set(event.translationX * 0.22);
          })
          .onEnd(event => {
            const passed =
              Math.abs(event.translationX) > 54 ||
              Math.abs(event.velocityX) > 550;
            if (passed) {
              runOnJS(handleDirectionalStep)(event.translationX < 0 ? 1 : -1);
            }
            dragX.set(
              withTiming(0, {
                duration: reducedMotion ? 100 : 220,
                easing: Easing.out(Easing.cubic),
              }),
            );
          })
          .onFinalize(() => {
            if (dragX.get() !== 0) {
              dragX.set(
                withTiming(0, {
                  duration: reducedMotion ? 100 : 220,
                  easing: Easing.out(Easing.cubic),
                }),
              );
            }
          }),
      [canSwipe, dragX, handleDirectionalStep, reducedMotion],
    );
    const dragStyle = useAnimatedStyle(() => ({
      opacity: 1 - Math.min(Math.abs(dragX.get()) / 380, 0.18),
      transform: [{translateX: dragX.get()}],
    }));
    const outgoingSlideStyle = useAnimatedStyle(() => ({
      opacity: outgoingFade.get(),
    }));
    const incomingSlideStyle = useAnimatedStyle(() => ({
      opacity: slideFade.get(),
    }));
    const posterIncomingStyle = useAnimatedStyle(() => ({
      opacity: slideFade.get(),
      transform: [{translateX: slideShift.get()}],
    }));
    const contentTransitionStyle = useAnimatedStyle(() => ({
      opacity: contentOpacity.get(),
    }));
    const {data: heroData} = useHeroMetadata(
      hero?.link || '',
      provider.value,
    );

    const showHeroLibraryButton = useNavigationPreferencesStore(
      state => state.showHeroLibraryButton,
    );
    const inLibrary = useWatchListStore(
      state =>
        showHeroLibraryButton && state.watchList.some(item => item.link === hero?.link),
    );

    const toggleLibrary = () => {
      if (!hero?.link || !provider.value) {
        return;
      }
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectTick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      const item = {
        title: heroData?.title || hero.title,
        poster: heroData?.poster || heroData?.image || hero.image || '',
        link: hero.link,
        provider: provider.value,
      };
      const {collections, removeItem, setItemCollections} =
        useWatchListStore.getState();
      if (collections.length !== 1) {
        setLibraryItem(item);
      } else if (inLibrary) {
        removeItem(item.link);
      } else {
        setItemCollections(item, [collections[0].id]);
      }
    };

    const imageSource = useMemo(
      () => ({
        uri:
          heroData?.background ||
          heroData?.image ||
          heroData?.poster ||
          hero?.image ||
          '',
      }),
      [hero?.image, heroData],
    );
    const imageUri = imageSource.uri;
    // Posters and small images are shown blurred instead of stretched sharp.
    // The image is drawn once its size is known, so it never jumps from sharp
    // to blurred.
    const {ready: artworkReady, posterLike, aspectRatio} = useArtworkShape(imageUri);
    const {width: viewportWidth, height: viewportHeight} = useWindowDimensions();
    const {isTablet} = getDeviceLayoutInfo(viewportWidth, viewportHeight);
    const heroHeight = getAdaptiveHeroHeight(
      viewportWidth,
      viewportHeight,
      isTV,
      DEFAULT_HERO_HEIGHT,
    );
    const heroTextMaxWidth = Math.max(
      220,
      Math.min(isTablet ? 480 : 340, viewportWidth - 40),
    );
    const heroLogoWidth = Math.max(
      180,
      Math.min(posterLike ? 220 : isTablet ? 340 : 290, viewportWidth - 48),
    );
    // Keep the previous decoded slide mounted underneath while incoming art fades in.
    const [activeSlide, setActiveSlide] = useState<HeroSlideVisual | null>(() =>
      imageUri && artworkReady ? {uri: imageUri, posterLike} : null,
    );
    const [outgoingSlide, setOutgoingSlide] = useState<HeroSlideVisual | null>(
      null,
    );
    const activeSlideRef = useRef<HeroSlideVisual | null>(activeSlide);

    const heroSeamColor = useMemo(() => {
      const atmosphere = resolveAmbientAtmosphere(
        colorScheme,
        seed,
        dynamicAmbientEnabled ? ambientArtworkPrimary : undefined,
        dynamicAmbientEnabled ? ambientArtworkSecondary : undefined,
      );
      const seamRatio =
        viewportHeight > 0 ? Math.min(0.62, heroHeight / viewportHeight) : 0.48;
      return resolveAmbientSeamColor(atmosphere, isDark, seamRatio);
    }, [
      colorScheme,
      seed,
      dynamicAmbientEnabled,
      ambientArtworkPrimary,
      ambientArtworkSecondary,
      isDark,
      heroHeight,
      viewportHeight,
    ]);
    const heroGradientColors = useMemo(
      () =>
        isDark
          ? [
              'rgba(15, 19, 28, 0.44)',
              withHexAlpha(heroSeamColor, 0.06),
              withHexAlpha(heroSeamColor, 0.24),
              withHexAlpha(heroSeamColor, 0.66),
              withHexAlpha(heroSeamColor, 0.94),
              heroSeamColor,
            ]
          : [
              'rgba(22, 18, 15, 0.28)',
              withHexAlpha(heroSeamColor, 0.04),
              withHexAlpha(heroSeamColor, 0.22),
              withHexAlpha(heroSeamColor, 0.68),
              withHexAlpha(heroSeamColor, 0.95),
              heroSeamColor,
            ],
      [heroSeamColor, isDark],
    );

    const triggerCrossfade = useCallback(
      (uri: string) => {
        if (pendingCrossfadeUriRef.current !== uri) {
          return;
        }
        pendingCrossfadeUriRef.current = null;
        if (crossfadeFallbackTimerRef.current) {
          clearTimeout(crossfadeFallbackTimerRef.current);
          crossfadeFallbackTimerRef.current = null;
        }
        const duration = reducedMotion ? 130 : 540;
        outgoingFade.set(
          withTiming(0, {duration, easing: Easing.inOut(Easing.cubic)}),
        );
        slideFade.set(
          withTiming(
            1,
            {duration, easing: Easing.inOut(Easing.cubic)},
            finished => {
              if (finished) {
                runOnJS(setOutgoingSlide)(null);
              }
            },
          ),
        );
        slideShift.set(
          withTiming(0, {duration, easing: Easing.out(Easing.cubic)}),
        );
        contentOpacity.set(0.15);
        contentOpacity.set(
          withTiming(1, {
            duration: reducedMotion ? 110 : 420,
            easing: Easing.out(Easing.cubic),
          }),
        );
      },
      [contentOpacity, outgoingFade, reducedMotion, slideFade, slideShift],
    );

    useEffect(() => {
      return () => {
        if (crossfadeFallbackTimerRef.current) {
          clearTimeout(crossfadeFallbackTimerRef.current);
        }
      };
    }, []);

    useEffect(() => {
      if (!heroes.length && !imageUri) {
        pendingCrossfadeUriRef.current = null;
        activeSlideRef.current = null;
        setActiveSlide(null);
        setOutgoingSlide(null);
        outgoingFade.set(0);
        slideFade.set(1);
        return;
      }
      if (!imageUri || !artworkReady) {
        return;
      }
      const prev = activeSlideRef.current;
      if (prev && prev.uri === imageUri && prev.posterLike === posterLike) {
        return;
      }
      const next: HeroSlideVisual = {uri: imageUri, posterLike};
      if (prev && prev.uri !== imageUri) {
        setOutgoingSlide(prev);
        setActiveSlide(next);
        activeSlideRef.current = next;
        const dir = pendingDirectionRef.current;
        pendingDirectionRef.current = 0;
        if (crossfadeFallbackTimerRef.current) {
          clearTimeout(crossfadeFallbackTimerRef.current);
        }
        outgoingFade.set(1);
        slideFade.set(0);
        slideShift.set(dir * 12);
        pendingCrossfadeUriRef.current = imageUri;
        // Start synchronized fade as soon as the new Image decodes (with short fallback).
        crossfadeFallbackTimerRef.current = setTimeout(() => {
          triggerCrossfade(imageUri);
        }, 110);
        return;
      }
      setActiveSlide(next);
      activeSlideRef.current = next;
      outgoingFade.set(0);
      slideFade.set(1);
      slideShift.set(0);
      contentOpacity.set(1);
    }, [
      heroes.length,
      imageUri,
      artworkReady,
      posterLike,
      outgoingFade,
      slideFade,
      slideShift,
      contentOpacity,
      triggerCrossfade,
    ]);

    // The title block waits for the first measurement unless a slide is already shown.
    const textReady = !imageUri || artworkReady || Boolean(activeSlide);
    // The poster fills the space between the top buttons and the title block.
    // It is left out when that space is too small to show it well.
    const [contentHeight, setContentHeight] = useState(0);
    // Poster mode also uses a smaller logo and title to leave it more room.
    const posterTop = insets.top + (isTV ? 72 : 68);
    const posterBottom = HERO_CONTENT_BOTTOM + contentHeight + 12;
    const posterSize = fitArtworkSize(
      aspectRatio ?? 2 / 3,
      viewportWidth - 56,
      Math.max(0, heroHeight - posterTop - posterBottom),
    );
    const showPoster =
      posterLike &&
      contentHeight > 0 &&
      heroHeight - posterTop - posterBottom >= MIN_POSTER_HEIGHT;

    useEffect(() => {
      setLogoFailed(false);
    }, [heroData?.logo]);

    useEffect(() => {
      if (
        !dynamicAmbientEnabled ||
        !imageUri ||
        !isVisible ||
        !isFocused ||
        !appActive ||
        effectiveDrawerOpen ||
        isAccountOpen
      ) {
        return;
      }
      let cancelled = false;
      const cancelIdle = scheduleWhenIdle(
        () => {
          extractImageAccent(imageUri, 'shared-image-accent-v3:' + imageUri).then(
            rawAccent => {
              if (cancelled || !rawAccent) return;
              useAmbientStore
                .getState()
                .setAmbientArtwork(
                  rawAccent,
                  mixHex(rawAccent, isDark ? '#25213B' : '#FFFFFF', 0.35),
                  hero?.link,
                );
            },
          );
        },
        120,
        false,
      );
      return () => {
        cancelled = true;
        cancelIdle();
      };
    }, [
      appActive,
      dynamicAmbientEnabled,
      hero?.link,
      imageUri,
      isAccountOpen,
      isDark,
      effectiveDrawerOpen,
      isFocused,
      isVisible,
    ]);

    useEffect(() => {
      if (!searchActive) {
        return;
      }
      const frame = requestAnimationFrame(() =>
        searchFieldRef.current?.focus(),
      );
      return () => cancelAnimationFrame(frame);
    }, [searchActive]);

    const suppressSuggestionsRef = useRef(false);

    const handleTextChange = useCallback((text: string) => {
      suppressSuggestionsRef.current = false;
      setSearchText(text);
    }, []);

    const submitProviderSearch = useCallback(
      (value: string) => {
        Keyboard.dismiss();
        const query = value.trim();
        if (!query) {
          return;
        }
        setSearchActive(false);
        setSearchText('');
        setSuggestions([]);
        if (/^https?:\/\//i.test(query)) {
          navigation.navigate('Info', {
            link: query,
            provider: provider.value,
          });
          return;
        }
        navigation.navigate('ScrollList', {
          providerValue: provider.value,
          filter: query,
          title: provider.display_name,
          isSearch: true,
        });
      },
      [navigation, provider.display_name, provider.value],
    );

    const handleSelectSuggestion = useCallback(
      (title: string) => {
        const cleanTitle = sanitizeSearchQuery(title);
        Keyboard.dismiss();
        suppressSuggestionsRef.current = true;
        setSuggestions([]);
        setSearchText(cleanTitle);
        submitProviderSearch(cleanTitle);
      },
      [submitProviderSearch],
    );

    // Fill the field for editing; suggestions refresh for the new text.
    const handleFillSuggestion = useCallback((title: string) => {
      setSearchText(sanitizeSearchQuery(title));
    }, []);

    // Debounced IMDb search suggestions for home page search. The timer lives in
    // the effect so the component stays compatible with React Compiler.
    useEffect(() => {
      if (!searchActive || searchText.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(async () => {
        if (suppressSuggestionsRef.current) {
          setSuggestions([]);
          return;
        }
        const results = await fetchIMDbSuggestions(searchText.trim());
        if (!cancelled) {
          setSuggestions(results);
        }
      }, 250);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [searchText, searchActive]);

    const genres = useMemo(
      // Poster mode keeps genres to one short row to leave the poster room.
      () =>
        normalizeContentTags(heroData?.genre || heroData?.tags || []).slice(0, posterLike ? 3 : 4),
      [heroData, posterLike],
    );
    const heroRating = useMemo(() => {
      const raw = heroData?.imdbRating ?? heroData?.rating;
      if (raw === undefined || raw === null) return undefined;
      const num = parseFloat(String(raw));
      return Number.isFinite(num) && num > 0 ? num.toFixed(1) : undefined;
    }, [heroData]);
    const heroYear = useMemo(() => {
      const raw = heroData?.releaseInfo || heroData?.year || heroData?.releaseDate;
      if (!raw) return undefined;
      const match = String(raw).match(/\d{4}(?:[–-]\d{4})?/);
      return match ? match[0] : undefined;
    }, [heroData]);
    const heroKindLabel = useMemo(() => {
      const t = String(heroData?.type || '').toLowerCase();
      if (t === 'series' || t === 'tv') return 'SERIES';
      if (t === 'movie' || t === 'film') return 'FILM';
      return 'FEATURED';
    }, [heroData]);
    const heroBlurb = useMemo(() => {
      if (posterLike) return undefined;
      const raw = heroData?.description || heroData?.synopsis;
      return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : undefined;
    }, [heroData, posterLike]);
    const openDetails = useCallback(() => {
      if (!hero?.link) {
        return;
      }
      navigation.navigate('Info', {
        link: hero.link,
        provider: provider.value,
        poster: heroData?.poster || heroData?.image || heroData?.background,
      });
    }, [hero, heroData, navigation, provider.value]);

    return (
      <View style={{position: 'relative', overflow: 'visible'}}>
        <GestureDetector gesture={swipeGesture}>
          <View
            style={{
              backgroundColor: 'transparent',
              height: heroHeight,
              overflow: 'hidden',
            }}>
            <View style={{position: 'absolute', inset: 0}}>
              {!activeSlide ? (
                <View
                  style={{
                    flex: 1,
                    backgroundColor: heroSeamColor,
                  }}
                />
              ) : (
                <>
                  {outgoingSlide ? (
                    <Animated.View
                      style={[StyleSheet.absoluteFill, outgoingSlideStyle]}>
                      <Image
                        key={`out:${outgoingSlide.uri}`}
                        source={{uri: outgoingSlide.uri}}
                        resizeMode="cover"
                        resizeMethod="resize"
                        fadeDuration={0}
                        {...{resizeMultiplier: isTV ? 1 : 0.5}}
                        blurRadius={outgoingSlide.posterLike ? (isTV ? 20 : 12) : 0}
                        style={{
                          height: '100%',
                          opacity: outgoingSlide.posterLike ? 0.68 : 1,
                          width: '100%',
                        }}
                      />
                    </Animated.View>
                  ) : null}
                  <Animated.View
                    style={[StyleSheet.absoluteFill, incomingSlideStyle]}>
                    <Image
                      key={`in:${activeSlide.uri}`}
                      source={{uri: activeSlide.uri}}
                      onLoad={() => triggerCrossfade(activeSlide.uri)}
                      onError={() => triggerCrossfade(activeSlide.uri)}
                      resizeMode="cover"
                      resizeMethod="resize"
                      fadeDuration={0}
                      {...{resizeMultiplier: isTV ? 1 : 0.5}}
                      blurRadius={activeSlide.posterLike ? (isTV ? 20 : 12) : 0}
                      style={{
                        height: '100%',
                        opacity: activeSlide.posterLike ? 0.68 : 1,
                        width: '100%',
                      }}
                    />
                  </Animated.View>
                </>
              )}
            </View>

            {/* Smooth atmospheric dissolve gradient reaching 100% seam match at hero bottom */}
            <SmoothCrossfadeGradient
              colors={heroGradientColors}
              locations={HERO_GRADIENT_LOCATIONS}
              durationMs={1500}
              style={{position: 'absolute', inset: 0}}
            />
          {outgoingSlide && outgoingSlide.posterLike && contentHeight > 0 && heroHeight - posterTop - posterBottom >= MIN_POSTER_HEIGHT ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  alignItems: 'center',
                  justifyContent: 'center',
                  bottom: posterBottom,
                  left: 0,
                  position: 'absolute',
                  right: 0,
                  top: posterTop,
                },
                dragStyle,
                outgoingSlideStyle,
              ]}>
              <View
                style={{
                  width: posterSize.width,
                  height: posterSize.height,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surfaceContainer,
                  overflow: 'hidden',
                }}>
                <Image
                  source={{uri: outgoingSlide.uri}}
                  resizeMode="contain"
                  resizeMethod="resize"
                  fadeDuration={0}
                  style={{height: '100%', width: '100%'}}
                />
              </View>
            </Animated.View>
          ) : null}
          {showPoster && activeSlide ? (
            // The sharp poster sits over the dimmed copy, between the top
            // buttons and the title block, never behind the text.
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  alignItems: 'center',
                  justifyContent: 'center',
                  bottom: posterBottom,
                  left: 0,
                  position: 'absolute',
                  right: 0,
                  top: posterTop,
                },
                dragStyle,
                posterIncomingStyle,
              ]}>
              <View
                style={{
                  width: posterSize.width,
                  height: posterSize.height,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surfaceContainer,
                  overflow: 'hidden',
                }}>
                <Image
                  source={{uri: activeSlide.uri}}
                  resizeMode="contain"
                  resizeMethod="resize"
                  fadeDuration={0}
                  style={{height: '100%', width: '100%'}}
                />
              </View>
            </Animated.View>
          ) : null}

          <TVFocusGuide
            trapFocusUp={true}
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              justifyContent: 'space-between',
              left: isTV ? 24 : 16,
              position: 'absolute',
              right: isTV ? 48 : 16,
              top: insets.top + (isTV ? 16 : 6),
              zIndex: 30,
            }}>
            <AccountAvatarButton
              ref={hamburgerRef}
              onLayout={updateHamburgerNode}
              disabled={effectiveDrawerOpen || isAccountOpen}
              hasTVPreferredFocus={isTV && !effectiveDrawerOpen && !isAccountOpen}
              nextFocusRight={searchNode ?? undefined}
              nextFocusDown={watchNowNode ?? undefined}
              nextFocusUp={hamburgerNode ?? undefined}
              onPress={onOpenAccount ?? onOpenDrawer}
            />
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel={`Switch catalog source, current ${provider.display_name}`}
                onPress={onOpenDrawer}
                borderRadius={999}
                style={{
                  alignItems: 'center',
                  backgroundColor: glass.artworkPillFill,
                  borderColor: glass.artworkBorder,
                  borderRadius: 999,
                  borderWidth: 1,
                  flexDirection: 'row',
                  gap: 8,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                }}>
                <MaterialCommunityIcons
                  name="layers-triple-outline"
                  size={16}
                  color="#F4F2ED"
                />
                <AppText
                  role="labelMediumEmphasized"
                  numberOfLines={1}
                  style={{color: '#F4F2ED'}}>
                  {provider?.display_name || 'Sources'}
                </AppText>
              </TVFocusable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Switch catalog source, current ${provider.display_name}`}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                onPress={onOpenDrawer}
                android_ripple={{color: 'rgba(255, 255, 255, 0.08)', borderless: false}}
                style={{
                  alignItems: 'center',
                  backgroundColor: glass.artworkPillFill,
                  borderColor: glass.artworkBorder,
                  borderRadius: 999,
                  borderWidth: 1,
                  flexDirection: 'row',
                  gap: 6,
                  maxWidth: Math.max(140, viewportWidth - insets.left - insets.right - 144),
                  minHeight: 34,
                  overflow: 'hidden',
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                }}>
                <View
                  pointerEvents="none"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.24)',
                    height: StyleSheet.hairlineWidth,
                    left: 12,
                    position: 'absolute',
                    right: 12,
                    top: 0,
                  }}
                />
                <AakBrandMark size="xs" showWordmark={false} />
                <AppText
                  role="labelSmallEmphasized"
                  numberOfLines={1}
                  style={{
                    color: '#F4F2ED',
                    fontFamily: FONT_FAMILIES.brand,
                    fontSize: 12,
                    fontWeight: '400',
                    letterSpacing: 1.2,
                  }}>
                  AAK STREAM
                </AppText>
                {provider?.display_name ? (
                  <>
                    <View
                      style={{
                        backgroundColor: 'rgba(244, 242, 237, 0.45)',
                        borderRadius: 2,
                        height: 3,
                        width: 3,
                      }}
                    />
                    <AppText
                      role="labelSmall"
                      numberOfLines={1}
                      style={{
                        color: 'rgba(244, 242, 237, 0.88)',
                        flexShrink: 1,
                        fontSize: 10.5,
                        paddingRight: 1,
                      }}>
                      {provider.display_name}
                    </AppText>
                  </>
                ) : null}
              </Pressable>
            )}
            <HeroTopButton
              ref={searchRef}
              onLayout={updateSearchNode}
              icon="magnify"
              iconColor="#F4F2ED"
              label={`Search in ${provider.display_name}`}
              nextFocusLeft={hamburgerNode ?? undefined}
              nextFocusRight={searchNode ?? undefined}
              nextFocusDown={watchNowNode ?? undefined}
              nextFocusUp={searchNode ?? undefined}
              onPress={() => setSearchActive(true)}
            />
          </TVFocusGuide>

          <Animated.View
            onLayout={event =>
              setContentHeight(event.nativeEvent.layout.height)
            }
            style={[
              {
                alignItems: 'center',
                bottom: HERO_CONTENT_BOTTOM,
                left: 20,
                position: 'absolute',
                right: 20,
              },
              contentTransitionStyle,
            ]}>
            {textReady ? (
              <View style={{alignItems: 'center', width: '100%'}}>
                {(heroData?.title || hero?.title) ? (
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: 8,
                      justifyContent: 'center',
                      marginBottom: posterLike ? 4 : 8,
                    }}>
                    <View
                      style={{
                        backgroundColor: 'transparent',
                        borderColor: getLiquidGlassBorderColor(isDark),
                        borderRadius: 999,
                        borderWidth: StyleSheet.hairlineWidth,
                        overflow: 'hidden',
                        paddingHorizontal: 9,
                        paddingVertical: 2.5,
                      }}>
                      <LiquidGlassBackdrop variant="pill" isDark={isDark} topRimInset={8} />
                      <AppText
                        role="labelSmallEmphasized"
                        style={{
                          color: colors.onSurfaceVariant,
                          fontSize: 9.5,
                          letterSpacing: 1.1,
                        }}>
                        {heroKindLabel}
                      </AppText>
                    </View>
                    {heroRating ? (
                      <View
                        style={{
                          alignItems: 'center',
                          backgroundColor: '#F5C518',
                          borderRadius: 999,
                          flexDirection: 'row',
                          gap: 3,
                          paddingHorizontal: 8,
                          paddingVertical: 2.5,
                        }}>
                        <MaterialCommunityIcons
                          name="star"
                          size={11}
                          color="#181A1F"
                        />
                        <AppText
                          role="labelSmallEmphasized"
                          style={{
                            color: '#181A1F',
                            fontSize: 10.5,
                            paddingHorizontal: 1,
                          }}>
                          {heroRating}
                        </AppText>
                      </View>
                    ) : null}
                    {heroYear ? (
                      <AppText
                        role="labelSmallEmphasized"
                        style={{color: colors.onSurfaceVariant}}>
                        {heroYear}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}

                {heroData?.logo && !logoFailed ? (
                  <Image
                    source={{uri: heroData.logo}}
                    onError={() => setLogoFailed(true)}
                    resizeMode="contain"
                    resizeMethod="resize"
                    style={
                      posterLike
                        ? {height: 58, width: heroLogoWidth}
                        : {height: 92, width: heroLogoWidth}
                    }
                  />
                ) : heroData?.title || hero?.title ? (
                  <AppText
                    numberOfLines={posterLike ? 1 : 2}
                    role={posterLike ? 'titleLargeEmphasized' : 'headlineLarge'}
                    style={{
                      color: colors.onBackground,
                      maxWidth: heroTextMaxWidth,
                      textAlign: 'center',
                    }}>
                    {heroData?.title || hero?.title}
                  </AppText>
                ) : null}

                {heroBlurb ? (
                  <AppText
                    numberOfLines={2}
                    role="bodySmall"
                    style={{
                      color: colors.onSurfaceVariant,
                      marginTop: 6,
                      maxWidth: heroTextMaxWidth,
                      textAlign: 'center',
                    }}>
                    {heroBlurb}
                  </AppText>
                ) : null}

                {genres.length > 0 ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 7,
                      justifyContent: 'center',
                      marginTop: posterLike ? 6 : 9,
                    }}>
                    {genres.map((genre: string) => (
                      <View
                        key={genre}
                        style={{
                          backgroundColor: 'transparent',
                          borderColor: getLiquidGlassBorderColor(isDark),
                          borderRadius: 999,
                          borderWidth: StyleSheet.hairlineWidth,
                          overflow: 'hidden',
                          paddingHorizontal: posterLike ? 12 : 14,
                          paddingVertical: posterLike ? 3.5 : 4.5,
                        }}>
                        <LiquidGlassBackdrop variant="pill" isDark={isDark} topRimInset={10} />
                        <AppText
                          role={
                            posterLike
                              ? 'labelSmallEmphasized'
                              : 'labelMediumEmphasized'
                          }
                          style={{color: colors.onSurface}}>
                          {genre}
                        </AppText>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: 10,
                justifyContent: 'center',
                marginTop: posterLike ? 10 : 14,
                width: '100%',
              }}>
              <Button
                ref={watchNowRef}
                onLayout={updateWatchNowNode}
                variant="filled"
                containerColor={colors.primary}
                contentColor={colors.onPrimary}
                nextFocusUp={hamburgerNode ?? undefined}
                onPress={openDetails}>
                Watch now
              </Button>
              {showHeroLibraryButton && (
                <HeroTopButton
                  filled
                  icon={inLibrary ? 'check' : 'plus'}
                  iconColor="#F4F2ED"
                  label={inLibrary ? 'Saved to Library' : 'Add to Library'}
                  onPress={toggleLibrary}
                  nextFocusLeft={watchNowNode}
                  nextFocusUp={hamburgerNode}
                />
              )}
            </View>
          </Animated.View>
          {/* Carousel position pill track */}
          {readyLinks.length > 1 ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                alignSelf: 'center',
                bottom: 9,
                flexDirection: 'row',
                gap: 5,
                position: 'absolute',
              }}>
              {heroes.map((post, index) =>
                readyLinks.includes(post.link) ? (
                  <View
                    key={post.link}
                    style={{
                      backgroundColor:
                        index === activeIndex
                          ? colors.primary
                          : isDark
                            ? 'rgba(244, 242, 237, 0.28)'
                            : 'rgba(24, 26, 31, 0.24)',
                      borderRadius: 3,
                      height: 4.5,
                      width: index === activeIndex ? 22 : 5,
                    }}
                  />
                ) : null,
              )}
            </View>
          ) : null}

          {libraryItem && (
            <LibraryCollectionDialog
              visible
              item={libraryItem}
              onClose={() => setLibraryItem(null)}
            />
          )}

          {/* Full-screen Search Overlay with Auto-completion Suggestions */}
          <Modal
            visible={searchActive}
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => {
              setSearchActive(false);
              setSearchText('');
              setSuggestions([]);
            }}>
            <SafeAreaView
              style={{flex: 1, backgroundColor: colors.background}}
              edges={['top', 'left', 'right']}>
              <AmbientBackdrop />
              <StatusBar style={isDark ? 'light' : 'dark'} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 16,
                  paddingTop: 8,
                  paddingBottom: 10,
                  gap: 8,
                }}>
                {isTV ? (
                  <TVFocusable
                    accessibilityLabel="Close search"
                    accessibilityRole="button"
                    hasTVPreferredFocus={true}
                    borderRadius={22}
                    focusScale={1.1}
                    onPress={() => {
                      setSearchActive(false);
                      setSearchText('');
                      setSuggestions([]);
                    }}
                    style={{
                      alignItems: 'center',
                      borderRadius: 22,
                      height: 44,
                      justifyContent: 'center',
                      width: 44,
                    }}>
                    <MaterialCommunityIcons
                      name="arrow-left"
                      size={26}
                      color={colors.onSurface}
                    />
                  </TVFocusable>
                ) : (
                  <Pressable
                    accessibilityLabel="Close search"
                    accessibilityRole="button"
                    android_ripple={{color: 'rgba(128, 128, 128, 0.2)', borderless: true}}
                    onPress={() => {
                      setSearchActive(false);
                      setSearchText('');
                      setSuggestions([]);
                    }}
                    style={{
                      alignItems: 'center',
                      borderRadius: 22,
                      height: 48,
                      justifyContent: 'center',
                      overflow: 'hidden',
                      width: 44,
                    }}>
                    <MaterialCommunityIcons
                      name="arrow-left"
                      size={26}
                      color={colors.onSurface}
                    />
                  </Pressable>
                )}

                <View style={{flex: 1}}>
                  <SearchField
                    ref={searchFieldRef}
                    value={searchText}
                    onChangeText={handleTextChange}
                    onSubmit={submitProviderSearch}
                    onClear={() => {
                      suppressSuggestionsRef.current = false;
                      setSearchText('');
                      setSuggestions([]);
                    }}
                    placeholder={`Search in ${provider.display_name}...`}
                  />
                </View>

                {isTV && searchText.length > 0 && (
                  <Pressable
                    accessibilityLabel="Clear search"
                    accessibilityRole="button"
                    onPress={() => {
                      suppressSuggestionsRef.current = false;
                      setSearchText('');
                      setSuggestions([]);
                    }}
                    style={{
                      alignItems: 'center',
                      height: 48,
                      justifyContent: 'center',
                      width: 36,
                    }}>
                    <MaterialCommunityIcons
                      name="close"
                      size={22}
                      color={colors.onSurfaceVariant}
                    />
                  </Pressable>
                )}
              </View>

              {/* Real-time Search Suggestions */}
              <View style={{flex: 1}}>
                <SearchSuggestions
                  suggestions={suggestions}
                  onSelectSuggestion={handleSelectSuggestion}
                  onFillSuggestion={handleFillSuggestion}
                />
              </View>
            </SafeAreaView>
          </Modal>
        </View>
      </GestureDetector>
      <SmoothCrossfadeGradient
        pointerEvents="none"
        colors={[
          withHexAlpha(heroSeamColor, 0),
          withHexAlpha(heroSeamColor, 0.86),
          heroSeamColor,
          withHexAlpha(heroSeamColor, 0.62),
          withHexAlpha(heroSeamColor, 0.20),
          withHexAlpha(heroSeamColor, 0),
        ]}
        locations={[0, 0.22, 0.36, 0.58, 0.80, 1]}
        durationMs={1500}
        style={{
          height: 88,
          left: 0,
          position: 'absolute',
          right: 0,
          top: heroHeight - 28,
        }}
      />
    </View>
    );
  },
);

Hero.displayName = 'Hero';

export default Hero;
