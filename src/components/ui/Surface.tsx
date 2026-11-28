import React from 'react';
import {StyleSheet, View, ViewProps} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {AAK_RADII, getThemeFromColors} from '../../theme/tokens';
import {isTV} from '../../lib/tv';

type SurfaceLevel = 'lowest' | 'low' | 'default' | 'high' | 'highest';

interface SurfaceProps extends ViewProps {
  level?: SurfaceLevel;
  outlined?: boolean;
}

const Surface = ({
  level = 'default',
  outlined = false,
  style,
  ...props
}: SurfaceProps) => {
  const colors = useM3Colors();
  const {glass, isDark} = getThemeFromColors(colors);
  const backgrounds: Record<SurfaceLevel, string> = {
    lowest: isDark ? 'rgba(17, 22, 32, 0.72)' : 'rgba(229, 221, 208, 0.76)',
    low: isDark ? 'rgba(24, 30, 44, 0.78)' : 'rgba(245, 240, 231, 0.84)',
    default: isDark ? 'rgba(31, 38, 54, 0.82)' : 'rgba(237, 230, 218, 0.88)',
    high: isDark ? 'rgba(39, 47, 66, 0.86)' : 'rgba(227, 219, 205, 0.90)',
    highest: isDark ? 'rgba(49, 58, 80, 0.90)' : 'rgba(216, 207, 192, 0.92)',
  };

  // This surface only paints a color, rounded corners and an optional border.
  // Keeping its children in RN avoids a Compose -> RN measurement boundary
  // for every card, including all the offscreen settings sections.
  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: backgrounds[level],
          borderRadius: isTV ? AAK_RADII.xl : 22,
          borderWidth: outlined ? 1 : StyleSheet.hairlineWidth,
          borderColor: outlined ? colors.outline : glass.border,
          ...(isDark
            ? {}
            : {
                shadowColor: '#181A1F',
                shadowOffset: {width: 0, height: 2},
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 1,
              }),
        },
        style,
      ]}
    />
  );
};

export default Surface;
