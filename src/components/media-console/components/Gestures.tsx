import {View, Text, Dimensions, StyleSheet} from 'react-native';
import type {LayoutChangeEvent} from 'react-native';
import React, {useState, useRef, useEffect, useCallback, useMemo} from 'react';
import Animated, {
  useAnimatedStyle,
  withTiming,
  withSequence,
  useSharedValue,
  withDelay,
  runOnJS,
  cancelAnimation,
} from 'react-native-reanimated';
import type {SharedValue} from 'react-native-reanimated';
import Icon from '@expo/vector-icons/MaterialIcons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AntDesign from '@expo/vector-icons/AntDesign';
import * as Brightness from 'expo-brightness';
import {VolumeManager} from 'react-native-volume-manager';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../../../lib/storage';
import {getPlayerVolumeLevels} from '../../../lib/playerVolume';
import {formatTime} from '../utils';

import {
  GestureDetector,
  Gesture,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

type GesturesProps = {
  maxVolume: number;
  onVolumeBoostChange: (boost: number) => void;
  forward: (time?: number) => void;
  rewind: (time?: number) => void;
  seekTo?: (time: number) => void;
  currentTime?: number;
  duration?: number;
  showHours?: boolean;
  seekColor?: string;
  onGestureSeekingChange?: (seeking: boolean) => void;
  togglePlayPause: () => void;
  seekerWidth: number;
  doubleTapTime: number;
  toggleControls: () => void;
  tapActionTimeout: React.MutableRefObject<NodeJS.Timeout | null>;
  tapAnywhereToPause: boolean;
  rewindTime: number;
  showControls: boolean;
  seekButtonsEnabled?: boolean;
  seekEnabled?: boolean;
  disableGesture: boolean;
  baseRate?: number;
  setPlayback: (rate: number) => void;
  clearControlTimeout: () => void;
  setControlTimeout: () => void;
  zoomScale: SharedValue<number>;
  zoomStartScale: SharedValue<number>;
  onSkipFeedback?: (side: 'left' | 'right', totalTime: number) => void;
};

const SWIPE_RANGE = 340;
const RIPPLE_FADE_DURATION = 380;

const Ripple = React.memo(
  ({
    visible,
    isLeft,
    totalTime,
  }: {
    visible: boolean;
    isLeft: boolean;
    totalTime: number;
  }) => {
    const scale = useSharedValue(0);
    const opacity = useSharedValue(0);

    useEffect(() => {
      cancelAnimation(scale);
      cancelAnimation(opacity);

      if (visible) {
        scale.value = 0.92;
        opacity.value = 0;
        scale.value = withTiming(1, {duration: 180});
        opacity.value = withSequence(
          withTiming(0.26, {duration: 100}),
          withDelay(120, withTiming(0, {duration: 180})),
        );
      } else {
        scale.value = 0.92;
        opacity.value = 0;
      }
    }, [visible, totalTime, scale, opacity]);

    const rippleStyle = useAnimatedStyle(
      () => ({
        opacity: opacity.value,
        transform: [{scale: scale.value}],
      }),
      [],
    );

    const contentRippleStyle = useAnimatedStyle(
      () => ({
        opacity: Math.min(opacity.value * 3.4, 1),
        transform: [{scale: scale.value}],
      }),
      [],
    );

    const containerStyle = useMemo(
      () => ({
        position: 'absolute' as const,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999,
      }),
      [],
    );

    const innerStyle = useMemo(
      () => ({
        position: 'absolute' as const,
        top: '-20%' as const,
        left: isLeft ? ('-48%' as const) : undefined,
        right: isLeft ? undefined : ('-48%' as const),
        width: '90%' as const,
        height: '140%' as const,
        backgroundColor: 'rgba(255, 255, 255, 0.24)',
        borderRadius: 9999,
      }),
      [isLeft],
    );

    const contentStyle = useMemo(
      () => ({
        position: 'absolute' as const,
        top: '50%' as const,
        marginTop: -24,
        left: isLeft ? ('22%' as const) : undefined,
        right: isLeft ? undefined : ('22%' as const),
        marginLeft: isLeft ? -44 : 0,
        marginRight: isLeft ? 0 : -44,
        width: 112,
        flexDirection: 'row' as const,
        justifyContent: 'center' as const,
        alignItems: 'center' as const,
        gap: 6,
      }),
      [isLeft],
    );

    const textStyle = useMemo(
      () => ({
        color: '#F5F3EE',
        fontSize: 19,
        fontWeight: '700' as const,
        fontVariant: ['tabular-nums'] as ('tabular-nums')[],
      }),
      [],
    );

    return visible ? (
      <View style={containerStyle} pointerEvents="none">
        <Animated.View style={[innerStyle, rippleStyle]} />
        <Animated.View style={[contentStyle, contentRippleStyle]}>
          {isLeft && <AntDesign name="double-left" size={22} color="#F5F3EE" />}
          {!isNaN(totalTime) && totalTime > 0 && (
            <Text style={textStyle}>
              {isLeft ? '-' : '+'}
              {Math.floor(totalTime)}s
            </Text>
          )}
          {!isLeft && <AntDesign name="double-right" size={22} color="#F5F3EE" />}
        </Animated.View>
      </View>
    ) : null;
  },
);

const INDICATOR_FADE_IN = 120;
const INDICATOR_FADE_OUT = 220;

const ControlOverlay = React.memo(
  ({
    value,
    sharedValue,
    isVisible,
    isVolume,
    maximum = 1,
    accentColor = '#FFFFFF',
  }: {
    value: number;
    sharedValue: SharedValue<number>;
    isVisible: boolean;
    isVolume: boolean;
    maximum?: number;
    accentColor?: string;
  }) => {
    const opacity = useSharedValue(0);
    const [mounted, setMounted] = useState(isVisible);
    const unmountRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      if (unmountRef.current) {
        clearTimeout(unmountRef.current);
        unmountRef.current = null;
      }
      cancelAnimation(opacity);

      if (isVisible) {
        setMounted(true);
        opacity.value = withTiming(1, {duration: INDICATOR_FADE_IN});
      } else {
        opacity.value = withTiming(0, {duration: INDICATOR_FADE_OUT});
        unmountRef.current = setTimeout(() => {
          setMounted(false);
          unmountRef.current = null;
        }, INDICATOR_FADE_OUT);
      }
    }, [isVisible, opacity]);

    useEffect(
      () => () => {
        if (unmountRef.current) {
          clearTimeout(unmountRef.current);
        }
      },
      [],
    );

    const fadeStyle = useAnimatedStyle(() => ({opacity: opacity.value}), []);

    const fillAnimatedStyle = useAnimatedStyle(() => {
      const ratio = Math.max(0, Math.min(1, sharedValue.value / maximum));
      return {
        height: `${Math.round(ratio * 100)}%`,
        backgroundColor: isVolume && sharedValue.value > 1 ? '#FFB74D' : accentColor,
      };
    }, [maximum, isVolume, accentColor]);

    const containerStyle = useMemo(
      () => ({
        position: 'absolute' as const,
        top: '50%' as const,
        marginTop: -96,
        left: isVolume ? ('6%' as const) : undefined,
        right: isVolume ? undefined : ('6%' as const),
        backgroundColor: 'rgba(12, 15, 22, 0.78)',
        borderColor: 'rgba(255, 255, 255, 0.16)',
        borderWidth: 1,
        borderRadius: 22,
        width: 58,
        paddingHorizontal: 8,
        paddingVertical: 14,
        alignItems: 'center' as const,
        zIndex: 1000,
      }),
      [isVolume],
    );

    const iconName = useMemo(() => {
      if (isVolume) {
        return value <= 0.01
          ? 'volume-off'
          : value < 0.35
            ? 'volume-down'
            : 'volume-up';
      }
      return value < 0.35 ? 'brightness-5' : value < 0.75 ? 'brightness-6' : 'brightness-7';
    }, [isVolume, value]);

    if (!mounted) return null;

    return (
      <Animated.View style={[containerStyle, fadeStyle]}>
        <Text
          style={{
            color: '#F5F3EE',
            marginBottom: 9,
            fontSize: 12,
            fontWeight: '700',
            fontVariant: ['tabular-nums'],
          }}>
          {Math.round(value * 100)}%
        </Text>
        <View
          style={{
            width: 5,
            height: 112,
            borderRadius: 3,
            overflow: 'hidden',
            justifyContent: 'flex-end',
            backgroundColor: 'rgba(255, 255, 255, 0.22)',
          }}>
          <Animated.View
            style={[
              {
                width: '100%',
                borderRadius: 3,
              },
              fillAnimatedStyle,
            ]}
          />
        </View>
        <View style={{marginTop: 10}}>
          <Icon name={iconName} size={20} color="#F5F3EE" />
        </View>
      </Animated.View>
    );
  },
);

const Gestures = ({
  maxVolume,
  onVolumeBoostChange,
  forward,
  rewind,
  seekTo,
  currentTime = 0,
  duration = 0,
  showHours = false,
  seekColor = '#FFFFFF',
  onGestureSeekingChange,
  togglePlayPause,
  toggleControls,
  doubleTapTime,
  tapActionTimeout,
  tapAnywhereToPause,
  rewindTime = 10,
  showControls = false,
  seekButtonsEnabled = false,
  seekEnabled = true,
  disableGesture,
  baseRate = 1,
  setPlayback,
  clearControlTimeout,
  setControlTimeout,
  zoomScale,
  zoomStartScale,
  onSkipFeedback,
}: GesturesProps) => {
  const baseRateRef = useRef(baseRate);
  baseRateRef.current = baseRate;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;

  const [rippleVisible, setRippleVisible] = useState(false);
  const [isLeftRipple, setIsLeftRipple] = useState(false);
  const [totalSkipTime, setTotalSkipTime] = useState(0);
  const [displayVolume, setDisplayVolume] = useState(0);
  const [displayBrightness, setDisplayBrightness] = useState(0);
  const [isVolumeVisible, setIsVolumeVisible] = useState(false);
  const [isBrightnessVisible, setIsBrightnessVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [swipeSeekState, setSwipeSeekState] = useState<{
    visible: boolean;
    targetTime: number;
    deltaSeconds: number;
  }>({visible: false, targetTime: 0, deltaSeconds: 0});

  const screenDimensions = useMemo(() => Dimensions.get('window'), []);
  const {width: SCREEN_WIDTH} = screenDimensions;

  const initialTapPosition = useRef({x: 0, y: 0});
  const isDoubleTapRef = useRef(false);
  const currentSideRef = useRef<'left' | 'right' | null>(null);
  const tapCountRef = useRef(0);
  const skipTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rippleHideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapTimeRef = useRef(0);
  const originalSettings = useRef({
    volume: 0,
    brightness: 0,
  });
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{x: number; y: number} | null>(null);
  const is2xActiveRef = useRef(false);
  const lastSwipeSeekUiRef = useRef(0);

  const gestureWidth = useSharedValue(0);
  const volumeValue = useSharedValue(0);
  const brightnessValue = useSharedValue(0);
  const startVolume = useSharedValue(0);
  const startBrightness = useSharedValue(0);
  const toastOpacity = useSharedValue(0);
  const is2xActiveShared = useSharedValue(false);
  const isPanActive = useSharedValue(false);
  const panAxis = useSharedValue<
    'none' | 'seek' | 'brightness' | 'volume'
  >('none');
  const currentTimeShared = useSharedValue(currentTime);
  const durationShared = useSharedValue(duration);
  const startSeekTime = useSharedValue(0);
  const previewSeekTime = useSharedValue(0);

  useEffect(() => {
    currentTimeShared.value = currentTime;
  }, [currentTime, currentTimeShared]);

  useEffect(() => {
    durationShared.value = duration;
  }, [duration, durationShared]);

  const toastAnimatedStyle = useAnimatedStyle(
    () => ({
      opacity: toastOpacity.value,
      transform: [
        {
          translateY: (1 - toastOpacity.value) * -6,
        },
      ],
    }),
    [],
  );

  const show2xToast = useCallback(() => {
    setToastMessage('2× speed');
    toastOpacity.value = withTiming(1, {duration: 150});
  }, [toastOpacity]);

  const hideToast = useCallback(() => {
    toastOpacity.value = withTiming(0, {duration: 150}, finished => {
      if (finished) {
        runOnJS(setToastMessage)(null);
      }
    });
  }, [toastOpacity]);

  const start2x = useCallback(() => {
    if (disableGesture || showControls || isPanActive.value) return;
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('impactMedium', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    is2xActiveRef.current = true;
    is2xActiveShared.value = true;
    setPlayback(2);
    show2xToast();
  }, [disableGesture, showControls, setPlayback, show2xToast, isPanActive, is2xActiveShared]);

  const cancel2x = useCallback(() => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    touchStartPosRef.current = null;
    is2xActiveShared.value = false;
    if (is2xActiveRef.current) {
      is2xActiveRef.current = false;
      setPlayback(baseRateRef.current);
      hideToast();
    }
  }, [hideToast, setPlayback, is2xActiveShared]);

  const handleTouchDown = useCallback(
    (x: number, y: number) => {
      if (disableGesture || showControls) return;
      cancel2x();
      touchStartPosRef.current = {x, y};
      longPressTimeoutRef.current = setTimeout(() => {
        start2x();
      }, 450);
    },
    [disableGesture, showControls, cancel2x, start2x],
  );

  const handleTouchMove = useCallback(
    (x: number, y: number) => {
      if (is2xActiveRef.current || !touchStartPosRef.current) return;
      const dx = Math.abs(x - touchStartPosRef.current.x);
      const dy = Math.abs(y - touchStartPosRef.current.y);
      if (dx > 8 || dy > 8) {
        cancel2x();
      }
    },
    [cancel2x],
  );

  const handleTouchUp = useCallback(() => {
    cancel2x();
  }, [cancel2x]);

  const beginSwipeSeek = useCallback(
    (targetTime: number) => {
      clearControlTimeout();
      onGestureSeekingChange?.(true);
      setSwipeSeekState({visible: true, targetTime, deltaSeconds: 0});
    },
    [clearControlTimeout, onGestureSeekingChange],
  );

  const updateSwipeSeekDisplay = useCallback(
    (targetTime: number, deltaSeconds: number) => {
      const now = Date.now();
      if (now - lastSwipeSeekUiRef.current < 32 && Math.abs(deltaSeconds) > 0) {
        return;
      }
      lastSwipeSeekUiRef.current = now;
      setSwipeSeekState({visible: true, targetTime, deltaSeconds});
    },
    [],
  );

  const finishSwipeSeek = useCallback(
    (targetTime: number, commit: boolean) => {
      setSwipeSeekState(prev => ({...prev, visible: false}));
      onGestureSeekingChange?.(false);
      if (commit) {
        if (settingsStorage.isHapticFeedbackEnabled()) {
          ReactNativeHapticFeedback.trigger('effectTick', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        }
        if (seekTo) {
          seekTo(targetTime);
        } else {
          const diff = targetTime - currentTimeRef.current;
          if (diff >= 0) forward(diff);
          else rewind(-diff);
        }
      }
      setControlTimeout();
    },
    [forward, onGestureSeekingChange, rewind, seekTo, setControlTimeout],
  );

  const resetState = useCallback(() => {
    isDoubleTapRef.current = false;
    currentSideRef.current = null;
    tapCountRef.current = 0;
    lastTapTimeRef.current = 0;
    if (skipTimeoutRef.current) {
      clearTimeout(skipTimeoutRef.current);
      skipTimeoutRef.current = null;
    }
  }, []);

  const handleSkip = useCallback(async () => {
    const side = currentSideRef.current;

    try {
      const count = Number(tapCountRef.current) - 1;
      const baseTime = Number(rewindTime);
      const skipTime = baseTime * count;

      if (!isNaN(skipTime) && skipTime > 0) {
        if (side === 'left') {
          rewind(skipTime);
        } else if (side === 'right') {
          forward(skipTime);
        }
      }
    } catch (error) {
      console.error('Error while skipping:', error);
    } finally {
      resetState();
      onSkipFeedback?.(side ?? 'right', 0);
      if (rippleHideRef.current) {
        clearTimeout(rippleHideRef.current);
      }
      rippleHideRef.current = setTimeout(() => {
        setRippleVisible(false);
        setTotalSkipTime(0);
        rippleHideRef.current = null;
      }, RIPPLE_FADE_DURATION);
      setControlTimeout();
    }
  }, [
    rewindTime,
    rewind,
    forward,
    resetState,
    setControlTimeout,
    onSkipFeedback,
  ]);

  const handleTap = useCallback(
    (touchX: number, touchY: number, side: 'left' | 'right') => {
      if (!seekEnabled) {
        // Non-seekable live streams don't support double-tap seek: toggle controls immediately.
        if (tapActionTimeout.current) {
          clearTimeout(tapActionTimeout.current);
          tapActionTimeout.current = null;
        }
        if (tapAnywhereToPause) togglePlayPause();
        else toggleControls();
        return;
      }

      clearControlTimeout();
      const now = Date.now();
      if (now - lastTapTimeRef.current > 500) {
        resetState();
      }

      if (!isDoubleTapRef.current) {
        isDoubleTapRef.current = true;
        initialTapPosition.current = {x: touchX, y: touchY};
        currentSideRef.current = side;
        tapCountRef.current = 1;
        lastTapTimeRef.current = now;

        if (tapActionTimeout.current) {
          clearTimeout(tapActionTimeout.current);
        }
        tapActionTimeout.current = setTimeout(() => {
          if (tapAnywhereToPause) {
            togglePlayPause();
          } else {
            toggleControls();
          }
          resetState();
          tapActionTimeout.current = null;
        }, doubleTapTime);
      } else {
        if (tapActionTimeout.current) {
          clearTimeout(tapActionTimeout.current);
          tapActionTimeout.current = null;
        }

        if (currentSideRef.current === side) {
          tapCountRef.current += 1;
          lastTapTimeRef.current = now;

          const count = Number(tapCountRef.current) - 1;
          const baseTime = Number(rewindTime);
          const newSkipTime = baseTime * count;

          if (seekButtonsEnabled) {
            onSkipFeedback?.(side, newSkipTime);
          } else {
            if (rippleHideRef.current) {
              clearTimeout(rippleHideRef.current);
              rippleHideRef.current = null;
            }
            setTotalSkipTime(newSkipTime);
            setIsLeftRipple(side === 'left');
            setRippleVisible(true);
          }

          if (skipTimeoutRef.current) {
            clearTimeout(skipTimeoutRef.current);
          }
          skipTimeoutRef.current = setTimeout(handleSkip, 350);
        } else {
          resetState();
          isDoubleTapRef.current = true;
          initialTapPosition.current = {x: touchX, y: touchY};
          currentSideRef.current = side;
          tapCountRef.current = 1;
          lastTapTimeRef.current = now;

          if (tapActionTimeout.current) {
            clearTimeout(tapActionTimeout.current);
          }
          tapActionTimeout.current = setTimeout(() => {
            resetState();
            tapActionTimeout.current = null;
          }, doubleTapTime);
        }
      }
    },
    [
      resetState,
      tapAnywhereToPause,
      togglePlayPause,
      toggleControls,
      doubleTapTime,
      rewindTime,
      handleSkip,
      clearControlTimeout,
      onSkipFeedback,
      seekButtonsEnabled,
      seekEnabled,
      tapActionTimeout,
    ],
  );

  const lastSystemVolume = useRef<number | null>(null);
  const pendingVolumeRef = useRef<number | null>(null);
  const volumeBridgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastVolumeBridgeAtRef = useRef(0);
  const flushSystemVolume = useCallback(() => {
    if (volumeBridgeTimerRef.current) {
      clearTimeout(volumeBridgeTimerRef.current);
      volumeBridgeTimerRef.current = null;
    }
    const target = pendingVolumeRef.current;
    if (target === null) return;
    pendingVolumeRef.current = null;
    lastVolumeBridgeAtRef.current = Date.now();
    if (lastSystemVolume.current !== target) {
      lastSystemVolume.current = target;
      VolumeManager.setVolume(target).catch(() => {});
    }
  }, []);
  const updateSystemVolume = useCallback(
    (newVolume: number) => {
      const {level, system, boost} = getPlayerVolumeLevels(newVolume, maxVolume);
      const now = Date.now();
      if (lastSystemVolume.current !== system) {
        if (now - lastVolumeBridgeAtRef.current >= 40) {
          lastVolumeBridgeAtRef.current = now;
          lastSystemVolume.current = system;
          pendingVolumeRef.current = null;
          if (volumeBridgeTimerRef.current) {
            clearTimeout(volumeBridgeTimerRef.current);
            volumeBridgeTimerRef.current = null;
          }
          VolumeManager.setVolume(system).catch(() => {});
        } else {
          pendingVolumeRef.current = system;
          if (!volumeBridgeTimerRef.current) {
            volumeBridgeTimerRef.current = setTimeout(
              flushSystemVolume,
              40 - (now - lastVolumeBridgeAtRef.current),
            );
          }
        }
      }
      onVolumeBoostChange(boost);
      setDisplayVolume(level);
    },
    [flushSystemVolume, maxVolume, onVolumeBoostChange],
  );

  useEffect(() => {
    if (volumeValue.value > maxVolume) {
      volumeValue.value = maxVolume;
      updateSystemVolume(maxVolume);
    }
  }, [maxVolume, updateSystemVolume, volumeValue]);

  useEffect(() => {
    const listener = VolumeManager.addVolumeListener(({volume: system}) => {
      if (isPanActive.value) return;
      lastSystemVolume.current = system;
      if (system >= 1 && volumeValue.value > 1) return;
      volumeValue.value = system;
      setDisplayVolume(system);
      onVolumeBoostChange(1);
    });
    return () => listener.remove();
  }, [isPanActive, onVolumeBoostChange, volumeValue]);

  const pendingBrightnessRef = useRef<number | null>(null);
  const brightnessBridgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBrightnessBridgeAtRef = useRef(0);
  const flushSystemBrightness = useCallback(() => {
    if (brightnessBridgeTimerRef.current) {
      clearTimeout(brightnessBridgeTimerRef.current);
      brightnessBridgeTimerRef.current = null;
    }
    const target = pendingBrightnessRef.current;
    if (target === null) return;
    pendingBrightnessRef.current = null;
    lastBrightnessBridgeAtRef.current = Date.now();
    Brightness.setBrightnessAsync(target);
  }, []);
  useEffect(() => {
    return () => {
      if (volumeBridgeTimerRef.current) {
        clearTimeout(volumeBridgeTimerRef.current);
      }
      if (brightnessBridgeTimerRef.current) {
        clearTimeout(brightnessBridgeTimerRef.current);
      }
    };
  }, []);
  const updateSystemBrightness = useCallback((newBrightness: number) => {
    const clampedBrightness = Math.max(0, Math.min(1, newBrightness));
    const now = Date.now();
    if (now - lastBrightnessBridgeAtRef.current >= 40) {
      lastBrightnessBridgeAtRef.current = now;
      pendingBrightnessRef.current = null;
      if (brightnessBridgeTimerRef.current) {
        clearTimeout(brightnessBridgeTimerRef.current);
        brightnessBridgeTimerRef.current = null;
      }
      Brightness.setBrightnessAsync(clampedBrightness);
    } else {
      pendingBrightnessRef.current = clampedBrightness;
      if (!brightnessBridgeTimerRef.current) {
        brightnessBridgeTimerRef.current = setTimeout(
          flushSystemBrightness,
          40 - (now - lastBrightnessBridgeAtRef.current),
        );
      }
    }
    setDisplayBrightness(clampedBrightness);
  }, [flushSystemBrightness]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disableGesture)
        .maxPointers(1)
        .minDistance(10)
        .onTouchesDown(event => {
          'worklet';
          isPanActive.value = false;
          panAxis.value = 'none';
          is2xActiveShared.value = false;
          if (event.allTouches && event.allTouches.length > 0) {
            runOnJS(handleTouchDown)(
              event.allTouches[0].x,
              event.allTouches[0].y,
            );
          }
        })
        .onTouchesMove(event => {
          'worklet';
          if (event.allTouches && event.allTouches.length > 0) {
            runOnJS(handleTouchMove)(
              event.allTouches[0].x,
              event.allTouches[0].y,
            );
          }
        })
        .onTouchesUp(() => {
          'worklet';
          runOnJS(handleTouchUp)();
        })
        .onTouchesCancelled(() => {
          'worklet';
          runOnJS(handleTouchUp)();
        })
        .onStart(event => {
          'worklet';
          if (is2xActiveShared.value) {
            return;
          }
          isPanActive.value = true;
          runOnJS(cancel2x)();
          panAxis.value = 'none';
        })
        .onUpdate(event => {
          'worklet';
          if (is2xActiveShared.value || !isPanActive.value) {
            return;
          }
          const surfaceWidth = gestureWidth.value || SCREEN_WIDTH;
          if (panAxis.value === 'none') {
            const absX = Math.abs(event.translationX);
            const absY = Math.abs(event.translationY);
            if (absX < 8 && absY < 8) {
              return;
            }
            if (seekEnabled && durationShared.value > 0 && absX > absY * 1.2) {
              panAxis.value = 'seek';
              startSeekTime.value = currentTimeShared.value;
              previewSeekTime.value = currentTimeShared.value;
              runOnJS(beginSwipeSeek)(currentTimeShared.value);
            } else {
              const isLeftSide = event.x < surfaceWidth / 2;
              if (isLeftSide) {
                panAxis.value = 'brightness';
                startBrightness.value = brightnessValue.value;
                runOnJS(setIsBrightnessVisible)(true);
              } else {
                panAxis.value = 'volume';
                startVolume.value = volumeValue.value;
                runOnJS(setIsVolumeVisible)(true);
              }
            }
          }

          if (panAxis.value === 'seek') {
            const dur = durationShared.value;
            const spanSeconds = Math.min(180, Math.max(45, dur * 0.25));
            const deltaSeconds = (event.translationX / Math.max(240, surfaceWidth)) * spanSeconds;
            const nextTarget = Math.max(0, Math.min(dur, startSeekTime.value + deltaSeconds));
            previewSeekTime.value = nextTarget;
            runOnJS(updateSwipeSeekDisplay)(
              nextTarget,
              nextTarget - startSeekTime.value,
            );
          } else if (panAxis.value === 'brightness') {
            const change = -event.translationY / SWIPE_RANGE;
            const newBrightness = Math.max(
              0,
              Math.min(1, startBrightness.value + change),
            );
            brightnessValue.value = newBrightness;
            runOnJS(updateSystemBrightness)(newBrightness);
          } else if (panAxis.value === 'volume') {
            const change = -event.translationY / SWIPE_RANGE;
            const newVolume = Math.max(
              0,
              Math.min(maxVolume, startVolume.value + change),
            );
            volumeValue.value = newVolume;
            runOnJS(updateSystemVolume)(newVolume);
          }
        })
        .onEnd(() => {
          'worklet';
          if (panAxis.value === 'seek') {
            runOnJS(finishSwipeSeek)(previewSeekTime.value, true);
          } else if (panAxis.value === 'volume') {
            runOnJS(flushSystemVolume)();
          } else if (panAxis.value === 'brightness') {
            runOnJS(flushSystemBrightness)();
          }
          panAxis.value = 'none';
        })
        .onFinalize(() => {
          'worklet';
          if (panAxis.value === 'seek') {
            runOnJS(finishSwipeSeek)(previewSeekTime.value, false);
          } else if (panAxis.value === 'volume') {
            runOnJS(flushSystemVolume)();
          } else if (panAxis.value === 'brightness') {
            runOnJS(flushSystemBrightness)();
          }
          panAxis.value = 'none';
          isPanActive.value = false;
          is2xActiveShared.value = false;
          runOnJS(handleTouchUp)();
          runOnJS(setIsVolumeVisible)(false);
          runOnJS(setIsBrightnessVisible)(false);
        }),
    [
      SCREEN_WIDTH,
      gestureWidth,
      disableGesture,
      is2xActiveShared,
      isPanActive,
      panAxis,
      seekEnabled,
      durationShared,
      currentTimeShared,
      startSeekTime,
      previewSeekTime,
      beginSwipeSeek,
      updateSwipeSeekDisplay,
      finishSwipeSeek,
      handleTouchDown,
      handleTouchMove,
      handleTouchUp,
      cancel2x,
      flushSystemBrightness,
      flushSystemVolume,
      updateSystemBrightness,
      updateSystemVolume,
      maxVolume,
      brightnessValue,
      volumeValue,
      startBrightness,
      startVolume,
    ],
  );

  useEffect(() => {
    let mounted = true;

    const initializeSettings = async () => {
      try {
        const [currentVolume, currentBrightness] = await Promise.all([
          VolumeManager.getVolume(),
          Brightness.getBrightnessAsync(),
        ]);

        if (mounted) {
          originalSettings.current = {
            volume: currentVolume.volume,
            brightness: currentBrightness,
          };
          volumeValue.value = currentVolume.volume;
          lastSystemVolume.current = currentVolume.volume;
          brightnessValue.value = currentBrightness;
          setDisplayVolume(currentVolume.volume);
          setDisplayBrightness(currentBrightness);
        }
      } catch (error) {
        console.error('Error initializing settings:', error);
      }
    };

    initializeSettings();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (skipTimeoutRef.current) clearTimeout(skipTimeoutRef.current);
      if (rippleHideRef.current) clearTimeout(rippleHideRef.current);
      if (tapActionTimeout.current) clearTimeout(tapActionTimeout.current);
      if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    };
  }, [tapActionTimeout]);

  const containerStyle = useMemo(
    () => ({
      position: 'absolute' as const,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    }),
    [],
  );

  const gestureContainerStyle = useMemo(
    () => ({
      position: 'relative' as const,
      width: '100%' as const,
      height: '100%' as const,
      flexDirection: 'row' as const,
    }),
    [],
  );

  const handleGestureLayout = useCallback(
    (event: LayoutChangeEvent) => {
      gestureWidth.value = event.nativeEvent.layout.width;
    },
    [gestureWidth],
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .enabled(true)
        .shouldCancelWhenOutside(false)
        .onStart(() => {
          'worklet';
          zoomStartScale.value = zoomScale.value;
          runOnJS(clearControlTimeout)();
        })
        .onUpdate(event => {
          'worklet';
          zoomScale.value = Math.max(1, zoomStartScale.value * event.scale);
        })
        .onFinalize(() => {
          'worklet';
          zoomStartScale.value = zoomScale.value;
          runOnJS(setControlTimeout)();
        }),
    [clearControlTimeout, setControlTimeout, zoomScale, zoomStartScale],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .enabled(true)
        .maxDuration(250)
        .maxDistance(14)
        .onEnd((event, success) => {
          'worklet';
          if (success && !is2xActiveShared.value) {
            const side =
              event.x < (gestureWidth.value || SCREEN_WIDTH) / 2
                ? 'left'
                : 'right';
            runOnJS(handleTap)(event.x, event.y, side);
          }
        }),
    [SCREEN_WIDTH, gestureWidth, handleTap, is2xActiveShared],
  );

  const composedGesture = useMemo(
    () => Gesture.Simultaneous(pinchGesture, panGesture, tapGesture),
    [panGesture, pinchGesture, tapGesture],
  );

  const visualOverlayStyle = useMemo(
    () => ({
      position: 'absolute' as const,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 100000,
    }),
    [],
  );

  const swipeProgressRatio =
    duration > 0
      ? Math.max(0, Math.min(1, swipeSeekState.targetTime / duration))
      : 0;
  const swipeDeltaRounded = Math.round(swipeSeekState.deltaSeconds);

  return (
    <>
      <GestureHandlerRootView style={containerStyle}>
        <GestureDetector gesture={composedGesture}>
          <View style={gestureContainerStyle} onLayout={handleGestureLayout} />
        </GestureDetector>
      </GestureHandlerRootView>

      <View style={visualOverlayStyle} pointerEvents="none">
        <Ripple
          visible={rippleVisible && isLeftRipple}
          isLeft={true}
          totalTime={totalSkipTime}
        />
        <Ripple
          visible={rippleVisible && !isLeftRipple}
          isLeft={false}
          totalTime={totalSkipTime}
        />

        {swipeSeekState.visible ? (
          <View
            style={{
              position: 'absolute',
              top: '44%',
              alignSelf: 'center',
              backgroundColor: 'rgba(12, 15, 22, 0.84)',
              borderColor: 'rgba(255, 255, 255, 0.18)',
              borderWidth: 1,
              borderRadius: 18,
              paddingHorizontal: 18,
              paddingVertical: 11,
              minWidth: 176,
              alignItems: 'center',
              gap: 6,
            }}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
              <MaterialCommunityIcons
                name={swipeDeltaRounded >= 0 ? 'fast-forward' : 'rewind'}
                size={18}
                color={seekColor}
              />
              <Text
                style={{
                  color: '#F5F3EE',
                  fontSize: 16,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}>
                {formatTime({
                  duration,
                  time: swipeSeekState.targetTime,
                  showDuration: false,
                  showHours,
                  showTimeRemaining: false,
                })}
              </Text>
              <Text
                style={{
                  color: 'rgba(245, 243, 238, 0.72)',
                  fontSize: 13,
                  fontWeight: '600',
                  fontVariant: ['tabular-nums'],
                }}>
                ({swipeDeltaRounded >= 0 ? '+' : ''}
                {swipeDeltaRounded}s)
              </Text>
            </View>
            <View
              style={{
                width: 140,
                height: 3.5,
                borderRadius: 2,
                backgroundColor: 'rgba(255, 255, 255, 0.22)',
                overflow: 'hidden',
              }}>
              <View
                style={{
                  width: `${Math.round(swipeProgressRatio * 100)}%`,
                  height: '100%',
                  borderRadius: 2,
                  backgroundColor: seekColor,
                }}
              />
            </View>
          </View>
        ) : null}

        {toastMessage ? (
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: '100%',
                top: 48,
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: 8,
                zIndex: 1200,
              },
              toastAnimatedStyle,
            ]}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(12, 15, 22, 0.82)',
                borderColor: 'rgba(255, 255, 255, 0.18)',
                borderWidth: 1,
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
              }}>
              <MaterialCommunityIcons
                name="fast-forward"
                size={15}
                color="#F5F3EE"
              />
              <Text
                style={{
                  color: '#F5F3EE',
                  fontSize: 13.5,
                  fontWeight: '700',
                }}>
                {toastMessage}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <ControlOverlay
          value={displayVolume}
          sharedValue={volumeValue}
          maximum={maxVolume}
          isVisible={isVolumeVisible}
          isVolume={true}
          accentColor={seekColor}
        />
        <ControlOverlay
          value={displayBrightness}
          sharedValue={brightnessValue}
          isVisible={isBrightnessVisible}
          isVolume={false}
          accentColor={seekColor}
        />
      </View>
    </>
  );
};

export default Gestures;
