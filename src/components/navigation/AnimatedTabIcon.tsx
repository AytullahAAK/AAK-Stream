import React from 'react';
import Svg from 'react-native-svg';
import type {SharedValue} from 'react-native-reanimated';
import {FilledTabIcon, OutlineTabIcon} from './AnimatedTabIconParts';

const STATIC_ICON_PROGRESS = {value: 1} as SharedValue<number>;

export type AnimatedTabIconName =
  | 'home'
  | 'search'
  | 'watchlist'
  | 'download'
  | 'settings';

type AnimatedTabIconProps = {
  name: AnimatedTabIconName;
  active: boolean;
  color: string;
  size?: number;
};

export const AnimatedTabIcon = React.memo(function AnimatedTabIcon({
  name,
  active,
  color,
  size = 24,
}: AnimatedTabIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {active ? (
        <OutlineTabIcon
          name={name}
          color={color}
          progress={STATIC_ICON_PROGRESS}
        />
      ) : (
        <FilledTabIcon name={name} color={color} />
      )}
    </Svg>
  );
});
