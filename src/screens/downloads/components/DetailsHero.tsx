import React, {useState} from 'react';
import {Image, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../../theme/tokens';
import {isTV} from '../../../lib/tv';
import {TVFocusable} from '../../../components/tv';
import AppText from '../../../components/ui/Text';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';

export interface DetailsHeroProps {
  title: string;
  backgroundImage: string;
  posterLike: boolean;
  backdropReady: boolean;
  hasArtwork: boolean;
  synopsis?: string;
  subtitleRow?: React.ReactNode;
  onBack: () => void;
  onTitleLayout?: (height: number) => void;
}

export default function DetailsHero({
  title,
  backgroundImage,
  posterLike,
  backdropReady,
  hasArtwork,
  synopsis,
  subtitleRow,
  onBack,
  onTitleLayout,
}: DetailsHeroProps) {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const focusBorderColor = useTVFocusBorderColor();
  const [readMore, setReadMore] = useState(false);
  const [titleHeight, setTitleHeight] = useState(0);

  const posterTop = isTV ? 24 : insets.top + 12;
  const posterBottom = 12 + titleHeight + 12;
  const showPoster =
    posterLike &&
    !!backgroundImage &&
    titleHeight > 0 &&
    340 - posterTop - posterBottom >= 110;

  return (
    <>
      <View className="absolute h-[340px] w-full">
        {(backdropReady || !hasArtwork) && !!backgroundImage ? (
          <Image
            source={{uri: backgroundImage}}
            className="h-[340px] w-full"
            resizeMode="cover"
            resizeMethod="resize"
            blurRadius={posterLike ? 18 : 0}
            style={{opacity: posterLike ? 0.75 : 1}}
          />
        ) : null}
      </View>
      <View className="relative h-[340px] w-full">
        <LinearGradient
          colors={
            isDark
              ? ['rgba(15, 19, 28, 0.08)', 'rgba(15, 19, 28, 0.42)', 'transparent']
              : ['rgba(239, 233, 223, 0.06)', 'rgba(239, 233, 223, 0.56)', 'transparent']
          }
          locations={[0, 0.58, 1]}
          className="absolute h-full w-full"
        />
        {showPoster ? (
          <View
            pointerEvents="none"
            style={{
              alignItems: 'center',
              bottom: posterBottom,
              left: 0,
              position: 'absolute',
              right: 0,
              top: posterTop,
            }}>
            <View
              style={{
                aspectRatio: 2 / 3,
                borderRadius: 12,
                elevation: 12,
                height: '100%',
                overflow: 'hidden',
              }}>
              <Image
                source={{uri: backgroundImage}}
                resizeMode="cover"
                resizeMethod="resize"
                style={{height: '100%', width: '100%'}}
              />
            </View>
          </View>
        ) : null}
        <TVFocusable
          hasTVPreferredFocus={isTV}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          borderRadius={18}
          focusScale={1.1}
          focusBorderColor={focusBorderColor}
          onPress={onBack}
          style={{
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerHigh,
            borderColor: glass.border,
            borderRadius: 18,
            borderWidth: 1,
            height: 48,
            justifyContent: 'center',
            marginLeft: isTV ? 24 : 20,
            marginTop: isTV ? 24 : insets.top + 12,
            width: 48,
          }}>
          <MaterialCommunityIcons
            name="arrow-left"
            size={26}
            color={colors.onSurface}
          />
        </TVFocusable>
        <View
          className="absolute bottom-3 right-0 w-full px-5"
          onLayout={event => {
            const height = event.nativeEvent.layout.height;
            setTitleHeight(height);
            onTitleLayout?.(height);
          }}>
          <AppText
            role="headlineLargeEmphasized"
            className="capitalize"
            style={{color: colors.onBackground}}>
            {title}
          </AppText>
          {subtitleRow}
        </View>
      </View>

      {synopsis ? (
        <View className="px-5 pt-3" style={{backgroundColor: 'transparent'}}>
          <LinearGradient
            pointerEvents="none"
            colors={[
              isDark ? 'rgba(15, 19, 28, 0.55)' : 'rgba(239, 233, 223, 0.55)',
              isDark ? 'rgba(15, 19, 28, 0)' : 'rgba(239, 233, 223, 0)',
            ]}
            style={{
              height: 96,
              left: 0,
              position: 'absolute',
              right: 0,
              top: 0,
            }}
          />
          <View className="mb-7">
            <AppText
              role="titleLargeEmphasized"
              className="mb-2"
              style={{color: colors.onBackground}}>
              Synopsis
            </AppText>
            <AppText
              role="bodyLarge"
              style={{color: colors.onSurfaceVariant}}>
              {synopsis.length > 240 && !readMore
                ? `${synopsis.slice(0, 240)}...`
                : synopsis}
            </AppText>
            {synopsis.length > 240 ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel={
                  readMore ? 'Show less synopsis' : 'Read more synopsis'
                }
                onPress={() => setReadMore(value => !value)}
                borderRadius={8}
                focusScale={1.05}
                focusBorderColor={focusBorderColor}
                style={{
                  paddingVertical: 6,
                  paddingHorizontal: 4,
                  alignSelf: 'flex-start',
                }}>
                <AppText
                  role="labelLargeEmphasized"
                  style={{
                    color: colors.primary,
                    fontSize: 14,
                    fontWeight: '700',
                  }}>
                  {readMore ? 'Show less' : 'Read more'}
                </AppText>
              </TVFocusable>
            ) : null}
          </View>
        </View>
      ) : null}
    </>
  );
}
