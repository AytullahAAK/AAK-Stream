import React from 'react';
import {StyleSheet} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import type {VideoAnimations} from '../types';

export const Overlay = ({
  animations: {AnimatedView, controlsOpacity},
}: {
  animations: VideoAnimations;
}) => {
  return (
    <AnimatedView pointerEvents="none" style={[_styles.overlay, controlsOpacity]}>
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(8, 10, 15, 0.56)',
          'rgba(8, 10, 15, 0.0)',
          'rgba(8, 10, 15, 0.0)',
          'rgba(8, 10, 15, 0.64)',
        ]}
        locations={[0, 0.2, 0.78, 1]}
        style={StyleSheet.absoluteFill}
      />
    </AnimatedView>
  );
};

const _styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    bottom: 0,
    opacity: 0,
  },
});
