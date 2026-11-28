// @ts-nocheck
import React, {createRef} from 'react';
import {Platform, TouchableHighlight, View} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {Control} from '../Control';
import {NullControl} from '../NullControl';
import type {VideoAnimations} from '../../types';
import {styles} from './styles';
import {Loader} from '../Loader';

export const playPauseRef = createRef<TouchableHighlight>();

interface PlayPauseProps {
  animations: VideoAnimations;
  disablePlayPause: boolean;
  paused: boolean;
  buffering: boolean;
  togglePlayPause: () => void;
  resetControlTimeout: () => void;
  showControls: boolean;
  primaryColor: string;
  controlScale?: number;
}

// The rewind/forward buttons live in their own layer (see SeekControls) so the
// double-tap seek animation stays visible while the controls are hidden.
export const PlayPause = ({
  animations: {AnimatedView, ...animations},
  disablePlayPause,
  paused,
  buffering,
  togglePlayPause,
  resetControlTimeout,
  showControls,
  primaryColor,
  controlScale = 1,
}: PlayPauseProps) => {
  const animatedStyles = {
    zIndex: 99999,
  };

  if (disablePlayPause) {
    return <NullControl />;
  }

  const orbSize = 72 * controlScale;

  return (
    <AnimatedView
      pointerEvents={showControls ? 'box-none' : 'none'}
      style={[styles.container, animatedStyles, animations.controlsOpacity]}>
      <Control
        disabled={!showControls}
        callback={togglePlayPause}
        resetControlTimeout={resetControlTimeout}
        style={[
          styles.playContainer,
          {
            borderRadius: orbSize / 2,
          },
        ]}
        controlRef={playPauseRef}
        {...(Platform.isTV ? {hasTVPreferredFocus: showControls} : {})}>
        {buffering ? (
          <Loader color={primaryColor} />
        ) : (
          <View
            style={{
              width: orbSize,
              height: orbSize,
              borderRadius: orbSize / 2,
              backgroundColor: 'rgba(14, 17, 24, 0.56)',
              borderColor: 'rgba(255, 255, 255, 0.24)',
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000000',
              shadowOpacity: 0.35,
              shadowRadius: 16,
              shadowOffset: {width: 0, height: 6},
            }}>
            <MaterialIcons
              name={paused ? 'play-arrow' : 'pause'}
              size={44 * controlScale}
              color="rgba(255,255,255,0.96)"
              style={paused ? {marginLeft: 3} : undefined}
            />
          </View>
        )}
      </Control>
    </AnimatedView>
  );
};
