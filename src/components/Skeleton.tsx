import React, {useEffect} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import {useM3Colors} from '../theme/M3PaletteContext';
import {isColorDark} from '../theme/tokens';

type SkeletonLoaderProps = {
  width: number | string;
  height: number | string;
  style?: any;
  darkMode?: boolean;
  marginVertical?: number;
  children?: React.ReactNode;
  show?: boolean;
  baseColor?: string;
  highlightColor?: string;
};

// One shared native opacity pulse across all mounted skeletons so loading
// screens never allocate per-item loops or LinearGradient shaders.
const pulseValue = new Animated.Value(0.65);
let pulseUsers = 0;
let pulseLoop: Animated.CompositeAnimation | null = null;

const acquirePulse = () => {
  pulseUsers += 1;
  if (pulseLoop) {
    return;
  }
  pulseValue.setValue(0.6);
  pulseLoop = Animated.loop(
    Animated.sequence([
      Animated.timing(pulseValue, {
        toValue: 1,
        duration: 750,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(pulseValue, {
        toValue: 0.55,
        duration: 750,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    ]),
  );
  pulseLoop.start();
};

const releasePulse = () => {
  pulseUsers = Math.max(0, pulseUsers - 1);
  if (pulseUsers === 0 && pulseLoop) {
    pulseLoop.stop();
    pulseLoop = null;
  }
};

const SkeletonLoader = ({
  width,
  height,
  style,
  darkMode,
  marginVertical = 8,
  children,
  show = true,
  baseColor,
}: SkeletonLoaderProps) => {
  const m3 = useM3Colors();
  const visible = !(children && !show);

  useEffect(() => {
    if (!visible) {
      return;
    }
    acquirePulse();
    return releasePulse;
  }, [visible]);

  if (!visible) {
    return <>{children}</>;
  }

  const resolvedDark =
    darkMode !== undefined
      ? darkMode
      : isColorDark(m3?.background || m3?.surface);
  const resolvedColor =
    baseColor ||
    (resolvedDark
      ? m3?.surfaceContainerHigh || '#262930'
      : m3?.surfaceContainerHighest || '#DCE0E8');

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          backgroundColor: resolvedColor,
          height,
          marginVertical,
          opacity: pulseValue,
          width,
        },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  skeleton: {
    borderRadius: 12,
    overflow: 'hidden',
  },
});

export default SkeletonLoader;
