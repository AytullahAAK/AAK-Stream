import React from 'react';
import {
  Image,
  StyleSheet,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import AppText from './ui/Text';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {FONT_FAMILIES} from '../theme/typography';

const AAK_MARK_SOURCE = require('../../assets/aak-mark.png');

export type AakBrandMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const MARK_DIMENSIONS: Record<AakBrandMarkSize, number> = {
  xs: 24,
  sm: 32,
  md: 42,
  lg: 64,
  xl: 90,
};

interface AakBrandMarkProps {
  size?: AakBrandMarkSize;
  showWordmark?: boolean;
  subtitle?: string;
  compact?: boolean;
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
}

const AakBrandMark: React.FC<AakBrandMarkProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle,
  compact = false,
  accentColor,
  style,
  imageStyle,
}) => {
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const markSize = MARK_DIMENSIONS[size];
  const framePadding = size === 'xs' ? 3 : size === 'sm' ? 4 : size === 'md' ? 5 : 8;
  const frameSize = markSize + framePadding * 2;
  const frameRadius = Math.round(frameSize * 0.28);
  const resolvedAccent = accentColor || colors.primary;

  return (
    <View
      style={[
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: compact ? 8 : 12,
        },
        style,
      ]}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: isDark ? '#F1EEE7' : '#FAF8F4',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.22)' : glass.borderStrong,
          borderRadius: frameRadius,
          borderWidth: StyleSheet.hairlineWidth * 2,
          height: frameSize,
          justifyContent: 'center',
          padding: framePadding,
          shadowColor: size === 'xs' || size === 'sm' ? undefined : '#000000',
          shadowOffset:
            size === 'xs' || size === 'sm'
              ? undefined
              : {width: 0, height: isDark ? 4 : 2},
          shadowOpacity:
            size === 'xs' || size === 'sm' ? undefined : isDark ? 0.35 : 0.08,
          shadowRadius:
            size === 'xs' || size === 'sm' ? undefined : isDark ? 8 : 5,
          elevation: size === 'xs' || size === 'sm' ? 0 : isDark ? 5 : 2,
          width: frameSize,
        }}>
        <Image
          source={AAK_MARK_SOURCE}
          resizeMode="contain"
          accessibilityLabel="AAK Stream emblem"
          style={[
            {
              height: markSize,
              width: markSize,
            },
            imageStyle,
          ]}
        />
      </View>
      {showWordmark ? (
        <View style={{justifyContent: 'center'}}>
          <View style={{alignItems: 'baseline', flexDirection: 'row', gap: 5}}>
            <AppText
              role={
                size === 'xl'
                  ? 'headlineMediumEmphasized'
                  : size === 'lg'
                    ? 'titleLargeEmphasized'
                    : size === 'xs' || compact
                      ? 'titleSmallEmphasized'
                      : 'titleMediumEmphasized'
              }
              style={{
                color: colors.onBackground,
                fontFamily: FONT_FAMILIES.brand,
                fontWeight: '400',
                letterSpacing: 1.4,
              }}>
              AAK
            </AppText>
            <AppText
              role={
                size === 'xl'
                  ? 'titleSmallEmphasized'
                  : size === 'xs' || compact
                    ? 'labelSmallEmphasized'
                    : 'labelMediumEmphasized'
              }
              style={{
                color: resolvedAccent,
                letterSpacing: 2.3,
              }}>
              STREAM
            </AppText>
          </View>
          {subtitle ? (
            <AppText
              role="labelSmall"
              numberOfLines={1}
              style={{
                color: colors.onSurfaceVariant,
                letterSpacing: 0.4,
                marginTop: 1,
              }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default AakBrandMark;
