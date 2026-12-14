import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {memo, useEffect, useMemo} from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {RemotePlaybackStatus} from '../../lib/remote/types';
import {settingsStorage} from '../../lib/storage';
import {getLiquidGlassBorderColor} from '../ui/LiquidGlassBackdrop';
import AppText from '../ui/Text';

interface CastFloatingBubbleProps {
  visible: boolean;
  artwork?: string;
  title?: string;
  status: RemotePlaybackStatus;
  progressRatio?: number;
  accentColor?: string;
  bottomSafeOffset?: number;
  onPress: () => void;
  onDismiss: () => void;
}

const BUBBLE_SIZE = 62;
const EDGE_MARGIN = 14;
const DISMISS_ZONE_SIZE = 64;
const DISMISS_HIT_RADIUS = 74;

const triggerHaptic = () => {
  if (settingsStorage.isHapticFeedbackEnabled()) {
    ReactNativeHapticFeedback.trigger('effectTick', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });
  }
};

export const CastFloatingBubble: React.FC<CastFloatingBubbleProps> = memo(
  ({
    visible,
    artwork,
    title,
    status,
    accentColor = '#FFB74D',
    bottomSafeOffset = 94,
    onPress,
    onDismiss,
  }) => {
    const {width: windowWidth, height: windowHeight} = useWindowDimensions();
    const insets = useSafeAreaInsets();

    const minY = insets.top + 16;
    const maxY = Math.max(
      minY + 40,
      windowHeight - Math.max(insets.bottom, 16) - bottomSafeOffset - BUBBLE_SIZE,
    );
    const defaultX = Math.max(EDGE_MARGIN, windowWidth - BUBBLE_SIZE - EDGE_MARGIN);
    const defaultY = Math.min(maxY, Math.max(minY, windowHeight * 0.6));

    const posX = useSharedValue(defaultX);
    const posY = useSharedValue(defaultY);
    const startX = useSharedValue(defaultX);
    const startY = useSharedValue(defaultY);
    const isDragging = useSharedValue(false);
    const overDismiss = useSharedValue(false);
    const scale = useSharedValue(1);
    const dismissCenterX = windowWidth / 2;
    const dismissCenterY =
      windowHeight - Math.max(insets.bottom, 20) - 34 - DISMISS_ZONE_SIZE / 2;

    useEffect(() => {
      // Clamp bubble inside viewport when orientation or safe insets change.
      const snapRight = windowWidth - BUBBLE_SIZE - EDGE_MARGIN;
      const clampedX =
        posX.value > windowWidth / 2 - BUBBLE_SIZE / 2
          ? Math.max(EDGE_MARGIN, snapRight)
          : EDGE_MARGIN;
      const clampedY = Math.min(maxY, Math.max(minY, posY.value));
      posX.value = clampedX;
      posY.value = clampedY;
    }, [maxY, minY, posX, posY, windowWidth]);

    const panGesture = useMemo(
      () =>
        Gesture.Pan()
          .minDistance(6)
          .onStart(() => {
            startX.value = posX.value;
            startY.value = posY.value;
            isDragging.value = true;
            scale.value = withSpring(1.06, {damping: 16, stiffness: 280});
          })
          .onUpdate(event => {
            const nextX = Math.max(
              4,
              Math.min(
                windowWidth - BUBBLE_SIZE - 4,
                startX.value + event.translationX,
              ),
            );
            const nextY = Math.max(
              minY,
              Math.min(windowHeight - BUBBLE_SIZE - insets.bottom - 12, startY.value + event.translationY),
            );
            posX.value = nextX;
            posY.value = nextY;

            const bubbleCenterX = nextX + BUBBLE_SIZE / 2;
            const bubbleCenterY = nextY + BUBBLE_SIZE / 2;
            const dx = bubbleCenterX - dismissCenterX;
            const dy = bubbleCenterY - dismissCenterY;
            const hit = dx * dx + dy * dy <= DISMISS_HIT_RADIUS * DISMISS_HIT_RADIUS;
            if (hit !== overDismiss.value) {
              overDismiss.value = hit;
              if (hit) runOnJS(triggerHaptic)();
            }
          })
          .onEnd(() => {
            const shouldDismiss = overDismiss.value;
            isDragging.value = false;
            overDismiss.value = false;
            scale.value = withSpring(1, {damping: 18, stiffness: 260});
            if (shouldDismiss) {
              runOnJS(onDismiss)();
              return;
            }
            const middle = windowWidth / 2 - BUBBLE_SIZE / 2;
            const targetX =
              posX.value >= middle
                ? Math.max(EDGE_MARGIN, windowWidth - BUBBLE_SIZE - EDGE_MARGIN)
                : EDGE_MARGIN;
            const targetY = Math.min(maxY, Math.max(minY, posY.value));
            posX.value = withSpring(targetX, {damping: 19, stiffness: 240});
            posY.value = withSpring(targetY, {damping: 19, stiffness: 240});
          })
          .onFinalize(() => {
            isDragging.value = false;
            overDismiss.value = false;
            scale.value = withSpring(1, {damping: 18, stiffness: 260});
          }),
      [
        dismissCenterX,
        dismissCenterY,
        insets.bottom,
        isDragging,
        maxY,
        minY,
        onDismiss,
        overDismiss,
        posX,
        posY,
        scale,
        startX,
        startY,
        windowHeight,
        windowWidth,
      ],
    );

    const tapGesture = useMemo(
      () =>
        Gesture.Tap().onEnd((_event, success) => {
          if (success) {
            runOnJS(triggerHaptic)();
            runOnJS(onPress)();
          }
        }),
      [onPress],
    );

    const composedGesture = useMemo(
      () => Gesture.Exclusive(panGesture, tapGesture),
      [panGesture, tapGesture],
    );

    const bubbleStyle = useAnimatedStyle(() => ({
      transform: [
        {translateX: posX.value},
        {translateY: posY.value},
        {scale: overDismiss.value ? 0.88 : scale.value},
      ],
    }));

    const dismissZoneStyle = useAnimatedStyle(() => ({
      opacity: withTiming(isDragging.value ? 1 : 0, {duration: 140}),
      transform: [
        {translateY: withTiming(isDragging.value ? 0 : 28, {duration: 160})},
        {scale: withSpring(overDismiss.value ? 1.18 : 1, {damping: 16, stiffness: 260})},
      ],
    }));

    const dismissCircleStyle = useAnimatedStyle(() => ({
      backgroundColor: overDismiss.value
        ? 'rgba(220, 38, 38, 0.92)'
        : 'rgba(18, 22, 34, 0.88)',
      borderColor: overDismiss.value
        ? 'rgba(255, 180, 180, 0.95)'
        : 'rgba(255, 255, 255, 0.28)',
    }));

    if (!visible) return null;

    const isBuffering = status === 'buffering' || status === 'loading' || status === 'connecting';
    const isPlaying = status === 'playing';
    const ringColor =
      status === 'error'
        ? '#EF5350'
        : isPlaying
          ? accentColor
          : getLiquidGlassBorderColor(true);

    return (
      <View pointerEvents="box-none" style={styles.root}>
        {/* Messenger-style bottom magnetic stop-cast drop zone */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dismissContainer,
            {bottom: Math.max(insets.bottom, 20) + 34},
            dismissZoneStyle,
          ]}>
          <Animated.View style={[styles.dismissCircle, dismissCircleStyle]}>
            <MaterialCommunityIcons name="close" size={26} color="#FFFFFF" />
          </Animated.View>
          <AppText role="labelSmall" style={styles.dismissLabel}>
            Stop Cast
          </AppText>
        </Animated.View>

        {/* Draggable Messenger chat-head floating Cast bubble */}
        <GestureDetector gesture={composedGesture}>
          <Animated.View
            accessibilityRole="button"
            accessibilityLabel={
              title ? `Open cast controls for ${title}` : 'Open cast controls'
            }
            style={[
              styles.bubbleWrapper,
              {
                borderColor: ringColor,
                shadowColor: isPlaying ? accentColor : '#000',
              },
              bubbleStyle,
            ]}>
            <View style={styles.avatarContainer}>
              {artwork ? (
                <Image
                  source={{uri: artwork}}
                  resizeMode="cover"
                  style={styles.avatarImage}
                />
              ) : (
                <View style={styles.fallbackAvatar}>
                  <MaterialCommunityIcons
                    name="cast-connected"
                    size={26}
                    color="#FFFFFF"
                  />
                </View>
              )}
              <View pointerEvents="none" style={styles.glassRimOverlay} />
            </View>

            <View
              pointerEvents="none"
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    status === 'error'
                      ? '#EF5350'
                      : isPlaying
                        ? '#10B981'
                        : 'rgba(20, 26, 38, 0.94)',
                },
              ]}>
              {isBuffering ? (
                <ActivityIndicator size={11} color="#FFFFFF" />
              ) : (
                <MaterialCommunityIcons
                  name={
                    status === 'error'
                      ? 'alert-circle-outline'
                      : isPlaying
                        ? 'cast-connected'
                        : 'pause'
                  }
                  size={12}
                  color="#FFFFFF"
                />
              )}
            </View>
          </Animated.View>
        </GestureDetector>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 90,
    elevation: 90,
  },
  bubbleWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 2,
    backgroundColor: 'rgba(14, 18, 28, 0.94)',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 16,
  },
  avatarContainer: {
    flex: 1,
    borderRadius: BUBBLE_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(20, 25, 38, 0.96)',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  fallbackAvatar: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(24, 30, 44, 0.96)',
  },
  glassRimOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  statusBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(10, 12, 18, 0.95)',
    elevation: 4,
  },
  dismissContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dismissCircle: {
    width: DISMISS_ZONE_SIZE,
    height: DISMISS_ZONE_SIZE,
    borderRadius: DISMISS_ZONE_SIZE / 2,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 14,
  },
  dismissLabel: {
    color: '#F5F3EE',
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowRadius: 6,
  },
});
