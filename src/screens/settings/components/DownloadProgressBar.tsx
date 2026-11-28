import React from 'react';
import {DimensionValue, View} from 'react-native';
import {useM3Colors} from '../../../theme/M3PaletteContext';

const DownloadProgressBar = ({
  progress,
  color,
}: {
  progress: number;
  color: string;
}) => {
  const colors = useM3Colors();
  const width =
    `${Math.min(Math.max(progress, 0), 1) * 100}%` as DimensionValue;
  return (
    <View
      className="h-1.5 w-full overflow-hidden rounded-full"
      style={{backgroundColor: colors.surfaceContainerHighest}}>
      <View
        className="h-full rounded-full"
        style={{width, backgroundColor: color}}
      />
    </View>
  );
};

export default DownloadProgressBar;
