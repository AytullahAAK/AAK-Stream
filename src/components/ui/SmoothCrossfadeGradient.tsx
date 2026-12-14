import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useReducedMotion} from 'react-native-reanimated';

interface SmoothCrossfadeGradientProps {
  colors: string[];
  locations?: number[];
  start?: {x: number; y: number};
  end?: {x: number; y: number};
  durationMs?: number;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  style?: StyleProp<ViewStyle>;
}

const arraysEqual = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, idx) => item === b[idx]);

/**
 * Hardware-accelerated cross-dissolving LinearGradient that eliminates
 * 1-frame color flashes and abrupt snaps during ambient hero/detail shifts.
 */
export const SmoothCrossfadeGradient = React.memo(
  function SmoothCrossfadeGradient({
    colors,
    locations,
    start,
    end,
    durationMs = 1500,
    pointerEvents,
    style,
  }: SmoothCrossfadeGradientProps) {
    const reducedMotion = Boolean(useReducedMotion());
    const [pair, setPair] = useState<{base: string[]; next: string[] | null}>(
      () => ({base: colors, next: null}),
    );
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const pairRef = useRef(pair);

    useEffect(() => {
      pairRef.current = pair;
    }, [pair]);

    useEffect(() => {
      const currentTarget = pairRef.current.next ?? pairRef.current.base;
      if (arraysEqual(currentTarget, colors)) {
        return;
      }

      fadeAnim.stopAnimation();
      fadeAnim.setValue(0);
      setPair({base: currentTarget, next: colors});

      const duration = reducedMotion ? 160 : durationMs;
      const anim = Animated.timing(fadeAnim, {
        toValue: 1,
        duration,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start(({finished}) => {
        if (finished) {
          setPair({base: colors, next: null});
        }
      });

      return () => {
        anim.stop();
      };
    }, [colors, durationMs, fadeAnim, reducedMotion]);

    return (
      <View pointerEvents={pointerEvents} style={style}>
        <LinearGradient
          colors={pair.base}
          locations={locations}
          start={start}
          end={end}
          style={StyleSheet.absoluteFill}
        />
        {pair.next ? (
          <Animated.View
            renderToHardwareTextureAndroid
            style={[StyleSheet.absoluteFill, {opacity: fadeAnim}]}>
            <LinearGradient
              colors={pair.next}
              locations={locations}
              start={start}
              end={end}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        ) : null}
      </View>
    );
  },
);
