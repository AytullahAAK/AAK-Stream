import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Text, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import {Control} from '../Control';

const PRESET_SEEK_ICONS = new Set([5, 10, 15, 30]);

const getSeekIconName = (
  seekSeconds: number,
  isForward: boolean,
): React.ComponentProps<typeof MaterialCommunityIcons>['name'] => {
  if (PRESET_SEEK_ICONS.has(seekSeconds)) {
    return `${isForward ? 'fast-forward' : 'rewind'}-${seekSeconds}` as React.ComponentProps<
      typeof MaterialCommunityIcons
    >['name'];
  }
  return isForward ? 'fast-forward' : 'rewind';
};

interface SeekButtonProps {
  direction: 'backward' | 'forward';
  seekSeconds: number;
  onPress: () => void;
  disabled?: boolean;
  resetControlTimeout?: () => void;
  size?: number;
  /**
   * Accumulated seek time coming from the double-tap gesture. Drives the
   * label (+10 → +20 → +30) and replays the spring on every change.
   */
  skipTime?: number;
  /**
   * Controls are hidden most of the time; the button still fades in on its own
   * while a gesture seek is being accumulated.
   */
  visible?: boolean;
}

export const SeekButton = ({
  direction,
  seekSeconds,
  onPress,
  disabled,
  resetControlTimeout,
  size = 54,
  skipTime = 0,
  visible = true,
}: SeekButtonProps) => {
  const isForward = direction === 'forward';
  const prevSkipRef = useRef(0);
  // The accumulated value is kept on screen while the number springs home, so
  // it does not snap back to the plain "10" mid-flight.
  const [displaySkip, setDisplaySkip] = useState(0);
  const settleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Tapping the button directly accumulates the same way the double-tap
  // gesture does, so repeated presses read +10 → +20 → +30 instead of getting
  // stuck on the base value.
  const [pressSkip, setPressSkip] = useState(0);
  const pressSkipRef = useRef(0);
  const pressResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Gesture feedback wins when present; otherwise the local press count drives
  // the label and the animation.
  const activeSkip = skipTime > 0 ? skipTime : pressSkip;

  const rotation = useSharedValue(0);
  const iconScale = useSharedValue(1);
  const labelScale = useSharedValue(1);
  const labelTravel = useSharedValue(0);
  const opacity = useSharedValue(visible ? 1 : 0);

  // How far the number rides out past the arc while the count is building.
  const travelDistance = size * 0.85 * (isForward ? 1 : -1);
  const RETURN_DURATION = 340;

  // Eases in gently and eases out into place, so the number glides home
  // instead of snapping fast and bouncing at the end.
  const returnHome = useCallback(() => {
    cancelAnimation(labelTravel);
    labelTravel.value = withTiming(0, {
      duration: RETURN_DURATION,
      easing: Easing.inOut(Easing.cubic),
    });
  }, [labelTravel]);

  // Plays on every change of the accumulated value, from either a button press
  // or the double-tap gesture. The number is left parked outside; `returnHome`
  // brings it back once the count stops climbing.
  const kick = useCallback(
    () => {
      cancelAnimation(rotation);
      cancelAnimation(iconScale);
      cancelAnimation(labelScale);
      cancelAnimation(labelTravel);

      rotation.value = withSequence(
        withTiming(isForward ? 32 : -32, {
          duration: 110,
          easing: Easing.out(Easing.quad),
        }),
        withSpring(0, {damping: 12, stiffness: 200}),
      );
      iconScale.value = withSequence(
        withTiming(0.9, {duration: 70}),
        withSpring(1, {damping: 10, stiffness: 260}),
      );
      labelScale.value = withSequence(
        withTiming(1.24, {duration: 90}),
        withSpring(1, {damping: 11, stiffness: 220}),
      );

      labelTravel.value = withTiming(travelDistance, {
        duration: 150,
        easing: Easing.out(Easing.cubic),
      });
    },
    [
      iconScale,
      isForward,
      labelScale,
      labelTravel,
      rotation,
      travelDistance,
    ],
  );

  useEffect(() => {
    if (settleTimeoutRef.current) {
      clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    if (activeSkip > 0) {
      setDisplaySkip(activeSkip);
      if (activeSkip !== prevSkipRef.current) {
        kick();
      }
    } else if (prevSkipRef.current > 0) {
      returnHome();
      settleTimeoutRef.current = setTimeout(
        () => setDisplaySkip(0),
        RETURN_DURATION,
      );
    }
    prevSkipRef.current = activeSkip;
  }, [activeSkip, kick, returnHome]);

  useEffect(
    () => () => {
      if (settleTimeoutRef.current) {
        clearTimeout(settleTimeoutRef.current);
      }
      if (pressResetRef.current) {
        clearTimeout(pressResetRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, {duration: 110});
      return;
    }

    // Only wait when a number is still gliding back into the arc. Otherwise
    // fade out immediately so the buttons leave with the rest of the controls
    // instead of lingering behind them.
    const hide = withTiming(0, {duration: 240});
    opacity.value =
      displaySkip > 0 ? withDelay(RETURN_DURATION, hide) : hide;
  }, [displaySkip, opacity, visible]);

  const handlePress = useCallback(() => {
    // Each press seeks immediately; the label just reports the running total
    // for this burst of presses and clears once they stop.
    pressSkipRef.current += seekSeconds;
    setPressSkip(pressSkipRef.current);

    if (pressResetRef.current) {
      clearTimeout(pressResetRef.current);
    }
    pressResetRef.current = setTimeout(() => {
      pressSkipRef.current = 0;
      setPressSkip(0);
      pressResetRef.current = null;
    }, 700);

    onPress();
    resetControlTimeout?.();
  }, [onPress, resetControlTimeout, seekSeconds]);

  const wrapperAnimatedStyle = useAnimatedStyle(
    () => ({opacity: opacity.value}),
    [],
  );

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${rotation.value}deg`}, {scale: iconScale.value}],
  }));

  const labelAnimatedStyle = useAnimatedStyle(
    () => ({
      transform: [
        {translateX: labelTravel.value},
        {scale: labelScale.value},
      ],
    }),
    [],
  );

  const containerStyle = useMemo(
    () => ({
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: 'rgba(14, 17, 24, 0.44)',
      borderColor: 'rgba(255, 255, 255, 0.18)',
      borderWidth: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    }),
    [size],
  );

  // Widened past the icon so the travelling number is never clipped by the
  // wrapper's own bounds once it leaves the arc.
  const labelWrapperStyle = useMemo(
    () => ({
      position: 'absolute' as const,
      top: 0,
      bottom: 0,
      left: -size,
      right: -size,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    }),
    [size],
  );

  const isActive = displaySkip > 0;
  const hasPresetIcon = PRESET_SEEK_ICONS.has(seekSeconds);
  const color = isActive ? '#FFFFFF' : 'rgba(245, 243, 238, 0.92)';

  const labelTextStyle = useMemo(
    () => ({
      color: '#F5F3EE',
      fontSize: size * 0.25,
      fontWeight: '700' as const,
      includeFontPadding: false,
      textAlign: 'center' as const,
      backgroundColor: isActive ? 'rgba(12, 15, 22, 0.84)' : 'transparent',
      paddingHorizontal: isActive ? 7 : 0,
      paddingVertical: isActive ? 2 : 0,
      borderRadius: 999,
      overflow: 'hidden' as const,
    }),
    [isActive, size],
  );

  const burstLabel = isActive
    ? `${isForward ? '+' : '-'}${Math.floor(displaySkip)}`
    : !hasPresetIcon
      ? `${seekSeconds}`
      : '';

  return (
    // One opacity source only. Swapping between the controls fade and this
    // animated style mid-press could leave the button at opacity 0.
    <Animated.View style={wrapperAnimatedStyle}>
      <Control
        disabled={disabled}
        callback={handlePress}
        style={styles.control}
        accessibilityRole="button"
        accessibilityLabel={`${
          isForward ? 'Forward' : 'Rewind'
        } ${seekSeconds} seconds`}>
        <View style={containerStyle}>
          <Animated.View style={[iconAnimatedStyle, {alignItems: 'center', justifyContent: 'center'}]}>
            <MaterialCommunityIcons
              name={getSeekIconName(seekSeconds, isForward)}
              size={Math.round(size * 0.56)}
              color={color}
            />
            {!hasPresetIcon && !isActive && (
              <Text
                style={{
                  color,
                  fontSize: Math.max(9, Math.round(size * 0.2)),
                  fontWeight: '700',
                  marginTop: -2,
                  includeFontPadding: false,
                }}>
                {seekSeconds}s
              </Text>
            )}
          </Animated.View>
          {Boolean(isActive) && (
            <Animated.View
              pointerEvents="none"
              style={[labelWrapperStyle, labelAnimatedStyle]}>
              <Text style={labelTextStyle} numberOfLines={1}>
                {burstLabel}
              </Text>
            </Animated.View>
          )}
        </View>
      </Control>
    </Animated.View>
  );
};

interface SeekControlsProps {
  seekSeconds: number;
  onPressRewind: () => void;
  onPressForward: () => void;
  resetControlTimeout?: () => void;
  showControls: boolean;
  skipFeedbackLeft?: number;
  skipFeedbackRight?: number;
  size?: number;
  seekButtonsEnabled?: boolean;
  portrait?: boolean;
  hasPreviousEpisode?: boolean;
  hasNextEpisode?: boolean;
  onPreviousEpisode?: () => void;
  onNextEpisode?: () => void;
}

const TransportStepButton = ({
  icon,
  accessibilityLabel,
  size,
  portrait = false,
  disabled,
  visible,
  onPress,
  resetControlTimeout,
}: {
  icon: 'skip-previous' | 'skip-next';
  accessibilityLabel: string;
  size: number;
  portrait?: boolean;
  disabled: boolean;
  visible: boolean;
  onPress?: () => void;
  resetControlTimeout?: () => void;
}) => {
  const opacity = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {duration: visible ? 110 : 240});
  }, [opacity, visible]);
  const animatedStyle = useAnimatedStyle(() => ({opacity: opacity.value}), []);
  const btnSize = Math.round(size * (portrait ? 0.68 : 0.76));
  return (
    <Animated.View style={animatedStyle}>
      <Control
        disabled={!visible || disabled}
        callback={onPress}
        resetControlTimeout={resetControlTimeout}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.control,
          {padding: portrait ? 4 : 8, opacity: disabled ? 0.42 : 0.96},
        ]}>
        <View
          style={{
            width: btnSize,
            height: btnSize,
            borderRadius: btnSize / 2,
            backgroundColor: 'rgba(14, 17, 24, 0.56)',
            borderColor: 'rgba(255, 255, 255, 0.22)',
            borderWidth: 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MaterialIcons
            name={icon}
            size={Math.round(btnSize * 0.62)}
            color="#F5F3EE"
          />
        </View>
      </Control>
    </Animated.View>
  );
};

/**
 * Rewind/forward pair rendered in its own always-mounted layer, outside the
 * controls opacity animation. That is what lets a double-tap seek animate the
 * real button while the controls are hidden.
 */
export const SeekControls = ({
  seekSeconds,
  onPressRewind,
  onPressForward,
  resetControlTimeout,
  showControls,
  skipFeedbackLeft = 0,
  skipFeedbackRight = 0,
  size = 54,
  seekButtonsEnabled = true,
  portrait = false,
  hasPreviousEpisode = false,
  hasNextEpisode = false,
  onPreviousEpisode,
  onNextEpisode,
}: SeekControlsProps) => {
  const showEpisodeNav = Boolean(onPreviousEpisode || onNextEpisode);
  const sideGap = portrait ? 6 : 12;
  const controlScale = size / 54;
  // Anchor transport buttons symmetrically around PlayPause's 72*scale orb.
  const centerGap = Math.round(72 * controlScale + (portrait ? 34 : 52));
  const effectiveSeekSize = portrait && showEpisodeNav ? Math.round(size * 0.88) : size;
  return (
    // While the controls are hidden the layer must not swallow taps, otherwise
    // the gesture surface underneath never sees the double tap.
    <View
      pointerEvents={showControls ? 'box-none' : 'none'}
      style={styles.row}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: sideGap}} pointerEvents="box-none">
        {showEpisodeNav && (
          <TransportStepButton
            icon="skip-previous"
            accessibilityLabel="Previous episode"
            size={effectiveSeekSize}
            portrait={portrait}
            disabled={!hasPreviousEpisode}
            visible={showControls}
            onPress={onPreviousEpisode}
            resetControlTimeout={resetControlTimeout}
          />
        )}
        {seekButtonsEnabled && (
          <SeekButton
            direction="backward"
            seekSeconds={seekSeconds}
            size={effectiveSeekSize}
            disabled={!showControls}
            visible={showControls || skipFeedbackLeft > 0}
            skipTime={skipFeedbackLeft}
            onPress={onPressRewind}
            resetControlTimeout={resetControlTimeout}
          />
        )}
      </View>
      <View
        style={{width: centerGap}}
        pointerEvents="none"
      />
      <View style={{flexDirection: 'row', alignItems: 'center', gap: sideGap}} pointerEvents="box-none">
        {seekButtonsEnabled && (
          <SeekButton
            direction="forward"
            seekSeconds={seekSeconds}
            size={effectiveSeekSize}
            disabled={!showControls}
            visible={showControls || skipFeedbackRight > 0}
            skipTime={skipFeedbackRight}
            onPress={onPressForward}
            resetControlTimeout={resetControlTimeout}
          />
        )}
        {showEpisodeNav && (
          <TransportStepButton
            icon="skip-next"
            accessibilityLabel="Next episode"
            size={effectiveSeekSize}
            portrait={portrait}
            disabled={!hasNextEpisode}
            visible={showControls}
            onPress={onNextEpisode}
            resetControlTimeout={resetControlTimeout}
          />
        )}
      </View>
    </View>
  );
};

const styles = {
  row: {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    zIndex: 100000,
  },
  control: {
    opacity: 0.92,
  },
};
