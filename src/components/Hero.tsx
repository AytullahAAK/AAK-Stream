import {normalizeContentTags} from '../lib/contentTags';
import {fitArtworkSize} from '../lib/artworkLayout';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {StatusBar} from 'expo-status-bar';
import AmbientBackdrop from './AmbientBackdrop';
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
  Pressable,
  TouchableOpacity,
  View,
  findNodeHandle,
  Keyboard,
} from 'react-native';
import {extractImageAccent} from '../lib/imageAccent';
import LinearGradient from 'react-native-linear-gradient';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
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
import useAmbientStore from '../lib/zustand/ambientStore';
import useWatchListStore, {type WatchList} from '../lib/zustand/watchListStore';
import useNavigationPreferencesStore from '../lib/zustand/navigationPreferencesStore';
import LibraryCollectionDialog from './library/LibraryCollectionDialog';
import {useM3Colors} from '../theme/M3PaletteContext';
import {mixHex} from '../theme/seeds';
import {getThemeFromColors} from '../theme/tokens';
import AakBrandMark from './AakBrandMark';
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
  onOpenDrawer: () => void;
  onOpenAccount?: () => void;
}

const IMAGE_COLOR_FALLBACK = '#FFFFFF';

const withHexAlpha = (hex: string, alpha: number): string => {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    return `rgba(239, 233, 223, ${alpha})`;
  }
  const red = parseInt(clean.slice(0, 2), 16);
  const green = parseInt(clean.slice(2, 4), 16);
  const blue = parseInt(clean.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

const getReadableContentColor = (backgroundColor: string) => {
  const hex = backgroundColor.replace('#', '').slice(0, 6);
  if (hex.length !== 6) {
    return '#211F1E';
  }
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 145
    ? '#211F1E'
    : '#FFFFFF';
};

const DEFAULT_HERO_HEIGHT = 485;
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
        android_ripple={{color: 'rgba(244, 242, 237, 0.18)', borderless: false}}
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
    onOpenDrawer,
    onOpenAccount,
  }: HeroProps) => {
    const colors = useM3Colors();
    const {isDark, glass} = getThemeFromColors(colors);
    const ambientArtworkPrimary = useAmbientStore(state => state.artworkPrimary);
    const heroBaseColor = isDark ? '#0F131C' : '#EFE9DF';
    const safeHeroBase =
      typeof colors.background === 'string' &&
      /^#[0-9a-f]{6}$/i.test(colors.background)
        ? colors.background
        : heroBaseColor;
    const heroFadeColor =
      ambientArtworkPrimary && /^#[0-9a-f]{6}$/i.test(ambientArtworkPrimary)
        ? mixHex(ambientArtworkPrimary, safeHeroBase, isDark ? 0.88 : 0.82)
        : safeHeroBase;
    const insets = useSafeAreaInsets();
    const [logoFailed, setLogoFailed] = useState(false);
    const [searchActive, setSearchActive] = useState(false);
    const [libraryItem, setLibraryItem] = useState<WatchList | null>(null);
    const [searchText, setSearchText] = useState('');
    const [suggestions, setSuggestions] = useState<IMDbSuggestion[]>([]);
    const [searchButtonColor, setSearchButtonColor] = useState('#FFFFFF');
    const [loadedImageUri, setLoadedImageUri] = useState('');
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
      searchActive || !!libraryItem || isDrawerOpen || !isVisible || !isFocused || !appActive,
    );
    const navigation =
      useNavigation<NativeStackNavigationProp<HomeStackParamList>>();

    // Horizontal swipe changes the hero. The artwork follows the finger a
    // little, then springs back while the next hero fades in.
    const dragX = useSharedValue(0);
    const canSwipe = !isTV && readyLinks.length > 1;
    const swipeGesture = useMemo(
      () =>
        Gesture.Pan()
          .enabled(canSwipe)
          .activeOffsetX([-15, 15])
          .failOffsetY([-12, 12])
          .onUpdate(event => {
            dragX.set(event.translationX * 0.35);
          })
          .onEnd(event => {
            const passed =
              Math.abs(event.translationX) > 60 ||
              Math.abs(event.velocityX) > 600;
            if (passed) {
              runOnJS(step)(event.translationX < 0 ? 1 : -1);
            }
            dragX.set(withSpring(0, {damping: 20, stiffness: 220}));
          })
          .onFinalize(() => {
            if (dragX.get() !== 0) {
              dragX.set(withSpring(0, {damping: 20, stiffness: 220}));
            }
          }),
      [canSwipe, dragX, step],
    );
    const dragStyle = useAnimatedStyle(() => ({
      opacity: 1 - Math.min(Math.abs(dragX.get()) / 300, 0.35),
      transform: [{translateX: dragX.get()}],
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
    const heroHeight = isTV
      ? 440
      : viewportHeight > 0
        ? Math.min(545, Math.max(465, Math.round(viewportHeight * 0.59)))
        : DEFAULT_HERO_HEIGHT;
    // The title block waits for the same measurement, so it appears once at
    // its final size instead of shrinking when poster mode kicks in.
    const textReady = !imageUri || artworkReady;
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
      setSearchButtonColor(IMAGE_COLOR_FALLBACK);
    }, [hero?.link]);

    useEffect(() => {
      setLogoFailed(false);
    }, [heroData?.logo]);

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

    const updateSearchButtonColor = useCallback(
      () => setLoadedImageUri(imageUri || ''),
      [imageUri],
    );
    useEffect(() => {
      if (
        !isVisible ||
        isDrawerOpen ||
        !isFocused ||
        !appActive ||
        !imageUri ||
        loadedImageUri !== imageUri
      )
        return;
      let cancelled = false;
      extractImageAccent(imageUri, 'shared-image-accent-v3:' + imageUri).then(
        rawAccent => {
          if (cancelled || !rawAccent) return;
          useAmbientStore
            .getState()
            .setAmbientArtwork(rawAccent, mixHex(rawAccent, '#FFFFFF', 0.35), hero?.link);
          setSearchButtonColor(mixHex(rawAccent, '#FFFFFF', 0.72));
        },
      );
      return () => {
        cancelled = true;
      };
    }, [
      hero?.link,
      imageUri,
      loadedImageUri,
      isVisible,
      isDrawerOpen,
      isFocused,
      appActive,
    ]);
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
      <View style={{position: 'relative'}}>
        <GestureDetector gesture={swipeGesture}>
          <View
            style={{
              backgroundColor: 'transparent',
              height: heroHeight,
              overflow: 'hidden',
            }}>
            <Animated.View style={[{position: 'absolute', inset: 0}, dragStyle]}>
              {!imageUri ? (
                <View
                  style={{
                    flex: 1,
                    backgroundColor: colors.surfaceContainerHighest,
                  }}
                />
              ) : !artworkReady ? (
                <View
                  style={{
                    flex: 1,
                    backgroundColor: colors.surfaceContainerHighest,
                  }}
                />
              ) : (
                <Animated.Image
                  key={imageUri}
                  entering={FadeIn.duration(450)}
                  source={imageSource}
                  onLoad={updateSearchButtonColor}
                  resizeMode="cover"
                  resizeMethod="resize"
                  // A tall cover crop otherwise retains full-HD landscape bitmaps.
                  // Bound the phone background upload; the foreground stays sharp.
                  // Supported by the native Image view; missing from this TV fork's TS props.
                  {...{resizeMultiplier: isTV ? 1 : 0.5}}
                  blurRadius={posterLike ? (isTV ? 22 : 10) : 0}
                  style={{
                    height: '100%',
                    opacity: posterLike ? 0.72 : 1,
                    width: '100%',
                  }}
                />
              )}
            </Animated.View>

            {/* Vintage atmospheric & ambient dissolve gradient */}
            <LinearGradient
              colors={
                isDark
                  ? [
                      'rgba(15, 19, 28, 0.54)',
                      'rgba(15, 19, 28, 0.10)',
                      'rgba(24, 21, 30, 0.40)',
                      withHexAlpha(heroFadeColor, 0.78),
                      withHexAlpha(heroFadeColor, 0.96),
                      heroFadeColor,
                    ]
                  : [
                      'rgba(22, 18, 15, 0.40)',
                      'rgba(239, 233, 223, 0.04)',
                      'rgba(232, 216, 196, 0.34)',
                      withHexAlpha(heroFadeColor, 0.78),
                      withHexAlpha(heroFadeColor, 0.96),
                      heroFadeColor,
                    ]
              }
              locations={[0, 0.24, 0.56, 0.79, 0.92, 1]}
              style={{position: 'absolute', inset: 0}}
            />
          {showPoster ? (
            // The sharp poster sits over its blurred copy, between the top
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
              ]}>
              <Animated.View
                key={`poster-${imageUri}`}
                entering={FadeIn.duration(450)}
                style={{
                  width: posterSize.width,
                  height: posterSize.height,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: glass.artworkBorder,
                  shadowColor: '#000000',
                  shadowOffset: {width: 0, height: 10},
                  shadowOpacity: isDark ? 0.45 : 0.24,
                  shadowRadius: 20,
                  elevation: 14,
                  overflow: 'hidden',
                }}>
                <Image
                  source={imageSource}
                  resizeMode="contain"
                  resizeMethod="resize"
                  style={{height: '100%', width: '100%'}}
                />
              </Animated.View>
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
              disabled={isDrawerOpen || isAccountOpen}
              hasTVPreferredFocus={isTV && !isDrawerOpen && !isAccountOpen}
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
              <TouchableOpacity
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={`Switch catalog source, current ${provider.display_name}`}
                hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
                onPress={onOpenDrawer}
                style={{
                  alignItems: 'center',
                  backgroundColor: glass.artworkPillFill,
                  borderColor: glass.artworkBorder,
                  borderRadius: 999,
                  borderWidth: 1,
                  flexDirection: 'row',
                  gap: 6,
                  maxWidth: viewportWidth - 144,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                }}>
                <AakBrandMark size="xs" showWordmark={false} />
                <AppText
                  role="labelSmallEmphasized"
                  numberOfLines={1}
                  style={{
                    color: '#F4F2ED',
                    fontSize: 10.5,
                    fontWeight: '700',
                    letterSpacing: 1.3,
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
                        color: 'rgba(244, 242, 237, 0.86)',
                        flexShrink: 1,
                        fontSize: 10.5,
                        fontWeight: '600',
                      }}>
                      {provider.display_name}
                    </AppText>
                  </>
                ) : null}
              </TouchableOpacity>
            )}
            <HeroTopButton
              ref={searchRef}
              onLayout={updateSearchNode}
              icon="magnify"
              iconColor={searchButtonColor}
              label={`Search in ${provider.display_name}`}
              nextFocusLeft={hamburgerNode ?? undefined}
              nextFocusRight={searchNode ?? undefined}
              nextFocusDown={watchNowNode ?? undefined}
              nextFocusUp={searchNode ?? undefined}
              onPress={() => setSearchActive(true)}
            />
          </TVFocusGuide>

          <Animated.View
            entering={FadeInDown.delay(100)
              .springify()
              .damping(18)
              .stiffness(180)}
            onLayout={event =>
              setContentHeight(event.nativeEvent.layout.height)
            }
            style={{
              alignItems: 'center',
              bottom: HERO_CONTENT_BOTTOM,
              left: 20,
              position: 'absolute',
              right: 20,
            }}>
            {textReady ? (
              <Animated.View
                key={hero?.link || 'empty'}
                entering={FadeIn.duration(350)}
                style={{alignItems: 'center', width: '100%'}}>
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
                        backgroundColor: isDark
                          ? glass.pillFill
                          : 'rgba(24, 26, 31, 0.08)',
                        borderColor: glass.border,
                        borderRadius: 999,
                        borderWidth: 1,
                        paddingHorizontal: 9,
                        paddingVertical: 2.5,
                      }}>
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
                            fontSize: 10,
                            fontWeight: '800',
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
                        ? {height: 58, width: 220}
                        : {height: 92, width: 290}
                    }
                  />
                ) : heroData?.title || hero?.title ? (
                  <AppText
                    numberOfLines={posterLike ? 1 : 2}
                    role={posterLike ? 'titleLargeEmphasized' : 'headlineLarge'}
                    style={{
                      color: colors.onBackground,
                      maxWidth: 320,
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
                      maxWidth: 340,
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
                          backgroundColor: isDark
                            ? glass.pillFill
                            : 'rgba(250, 248, 244, 0.90)',
                          borderColor: glass.border,
                          borderRadius: 999,
                          borderWidth: 1,
                          paddingHorizontal: posterLike ? 10 : 12,
                          paddingVertical: posterLike ? 3 : 4.5,
                        }}>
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
              </Animated.View>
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
                containerColor={isDark ? searchButtonColor : colors.primary}
                contentColor={
                  isDark
                    ? getReadableContentColor(searchButtonColor)
                    : colors.onPrimary
                }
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
                    onPress={() => {
                      setSearchActive(false);
                      setSearchText('');
                      setSuggestions([]);
                    }}
                    style={({pressed}) => ({
                      alignItems: 'center',
                      height: 48,
                      justifyContent: 'center',
                      opacity: pressed ? 0.62 : 1,
                      width: 44,
                    })}>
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
                    style={({pressed}) => ({
                      alignItems: 'center',
                      height: 48,
                      justifyContent: 'center',
                      opacity: pressed ? 0.62 : 1,
                      width: 36,
                    })}>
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
      {/* Soft vintage ambient feather spilling smoothly below the hero banner */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          heroFadeColor,
          withHexAlpha(heroFadeColor, 0.56),
          withHexAlpha(heroFadeColor, 0),
        ]}
        locations={[0, 0.45, 1]}
        style={{
          bottom: -52,
          height: 54,
          left: 0,
          position: 'absolute',
          right: 0,
        }}
      />
    </View>
    );
  },
);

Hero.displayName = 'Hero';

export default Hero;
