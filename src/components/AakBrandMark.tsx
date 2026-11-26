import React from 'react';
import {Image, View, type ImageStyle, type StyleProp, type ViewStyle} from 'react-native';
import AppText from './ui/Text';
import {useM3Colors} from '../theme/M3PaletteContext';

const AAK_MARK_SOURCE = require('../../assets/aak-mark.png');

export type AakBrandMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const MARK_DIMENSIONS: Record<AakBrandMarkSize, number> = {
  xs: 24,
  sm: 32,
  md: 44,
  lg: 68,
  xl: 96,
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
  const markSize = MARK_DIMENSIONS[size];
  const resolvedAccent = accentColor || colors.primary;

  return (
    <View
      style={[
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: compact ? 8 : 10,
        },
        style,
      ]}>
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
                letterSpacing: 2.2,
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
