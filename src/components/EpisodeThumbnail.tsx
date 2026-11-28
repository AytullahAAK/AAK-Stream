import Ionicons from '@expo/vector-icons/Ionicons';
import React, {useEffect, useState} from 'react';
import {Image, View} from 'react-native';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';

export default function EpisodeThumbnail({
  uri,
  accentColor,
  progress,
  completed,
  onError,
}: {
  uri?: string;
  accentColor: string;
  progress?: number;
  completed?: boolean;
  onError?: () => void;
}) {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  const clampedProgress =
    typeof progress === 'number' && Number.isFinite(progress) && progress > 0
      ? Math.min(100, Math.max(4, progress * 100))
      : undefined;

  return (
    <View
      style={{
        backgroundColor: colors.surfaceContainerHighest,
        borderColor: glass.border,
        borderRadius: 10,
        borderWidth: 1,
        height: 62,
        overflow: 'hidden',
        position: 'relative',
        width: 110,
      }}>
      {uri && !failed ? (
        <Image
          source={{uri}}
          resizeMode="cover"
          resizeMethod="resize"
          onError={() => {
            setFailed(true);
            onError?.();
          }}
          style={{height: '100%', width: '100%'}}
        />
      ) : (
        <View
          style={{
            alignItems: 'center',
            flex: 1,
            justifyContent: 'center',
          }}>
          <Ionicons name="play-circle-outline" size={28} color={accentColor} />
        </View>
      )}
      {clampedProgress !== undefined && !completed ? (
        <View
          style={{
            backgroundColor: 'rgba(11, 13, 18, 0.58)',
            bottom: 0,
            height: 3.5,
            left: 0,
            position: 'absolute',
            right: 0,
          }}>
          <View
            style={{
              backgroundColor: accentColor,
              height: '100%',
              width: `${clampedProgress}%`,
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
