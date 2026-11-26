import React from 'react';
import {StyleSheet, View, ViewProps} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {AAK_GLASS, AAK_RADII} from '../../theme/tokens';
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
  const backgrounds: Record<SurfaceLevel, string> = {
    lowest: colors.surfaceContainerLowest,
    low: colors.surfaceContainerLow,
    default: colors.surfaceContainer,
    high: colors.surfaceContainerHigh,
    highest: colors.surfaceContainerHighest,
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
          borderColor: outlined ? colors.outline : AAK_GLASS.border,
        },
        style,
      ]}
    />
  );
};

export default Surface;
