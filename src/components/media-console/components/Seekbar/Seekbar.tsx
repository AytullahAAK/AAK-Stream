import type {PlaybackTimeline} from '../../../../lib/player/liveTimeline';
import React, {
  Dispatch,
  SetStateAction,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  View,
  GestureResponderHandlers,
  Image,
  Platform,
  Pressable,
  Text,
} from 'react-native';
import {styles} from './styles';
import {formatTime} from '../../utils';
import type {SkipInterval} from '../../../../lib/providers/types';

interface SeekbarProps {
  controlScale?: number;
  seekbarScale?: number;
  seekerFillWidth: number;
  seekerPosition: number;
  seekColor: string;
  cachedPosition: number;
  seekerPanHandlers: GestureResponderHandlers;
  setSeekerWidth: Dispatch<SetStateAction<number>>;
  time?: number;
  duration: number;
  timeline?: PlaybackTimeline;
  showDuration: boolean;
  showTimeRemaining: boolean;
  showHours: boolean;
  toggleTimer: () => void;
  resetControlTimeout: () => void;
  seeking: boolean;
  previewTime: number;
  thumbnailUri: string | null;
  thumbnailLoading: boolean;
  snapPosition: number | null;
  skips?: SkipInterval[];
}

const PREVIEW_WIDTH = 164;

export const Seekbar = ({
  seekColor,
  controlScale = 1,
  seekbarScale = 1,
  seekerFillWidth,
  seekerPosition,
  cachedPosition,
  seekerPanHandlers,
  setSeekerWidth,
  showDuration,
  showHours,
  showTimeRemaining,
  time,
  duration,
  timeline,
  toggleTimer,
  resetControlTimeout,
  seeking,
  previewTime,
  thumbnailUri,
  thumbnailLoading,
  snapPosition,
  skips,
}: SeekbarProps) => {
  // Keep the playback position from before the drag: `time` follows the thumb
  // while seeking and cannot serve as the offset baseline.
  const seekOrigin = useRef(time);
  useEffect(() => {
    if (!seeking) seekOrigin.current = time;
  }, [seeking, time]);
  const size = controlScale * seekbarScale;
  const [trackWidth, setTrackWidth] = useState(0);
  const previewLeft = useMemo(
    () =>
      Math.max(
        0,
        Math.min(
          Math.max(0, trackWidth - PREVIEW_WIDTH),
          seekerPosition - PREVIEW_WIDTH / 2,
        ),
      ),
    [seekerPosition, trackWidth],
  );
  const live = timeline?.isLive === true;
  const canSeek = timeline?.canSeek ?? duration > 0;
  const trackHeight = (seeking ? 7 : 4.5) * size;
  const containerHeight = 28 * size;
  const accentColor = seekColor || '#FFFFFF';
  const thumbCoreSize = (seeking ? 15 : 11.5) * size;
  const thumbHaloSize = (seeking ? 27 : 20) * size;
  const handleBoxSize = 28 * size;
  const timestampStyle = {
    color: 'rgba(248, 246, 241, 0.94)',
    fontSize: 11.5 * controlScale,
    lineHeight: 15 * controlScale,
    includeFontPadding: false,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    letterSpacing: 0.3,
  };

  return (
    <View
      style={{
        // Raised slightly above the bottom control row with clear visual breathing room.
        marginBottom: 20 + Math.max(44, 44 * controlScale) + controlScale,
        paddingHorizontal: 16,
        gap: 8,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      }}>
      {!live && <Pressable
        hitSlop={12}
        // TV uses the Player timeline; this toggle has no focus ring there.
        focusable={!Platform.isTV}
        accessibilityRole="button"
        accessibilityLabel={
          showTimeRemaining ? 'Show total duration' : 'Show remaining time'
        }
        style={styles.timePill}
        onPress={() => {
          toggleTimer();
          resetControlTimeout();
        }}>
        <Text style={timestampStyle}>
          {formatTime({
            duration,
            time,
            showDuration,
            showHours,
            showTimeRemaining: false,
          })}
        </Text>
      </Pressable>}
      <View
        style={{
          ...styles.container,
          width: '80%',
          height: containerHeight,
          alignSelf: 'center',
          flexShrink: 1,
          minWidth: 0,
          opacity: canSeek ? 1 : 0.35,
        }}
        collapsable={false}
        {...(canSeek ? seekerPanHandlers : {})}
        pointerEvents={canSeek ? 'auto' : 'none'}>
        {seeking && trackWidth > 0 ? (
          <View
            style={[styles.preview, {left: previewLeft, bottom: 36 * size}]}
            pointerEvents="none">
            {thumbnailUri ? (
              <Image
                key={thumbnailUri}
                source={{uri: thumbnailUri}}
                style={styles.previewImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.previewPlaceholder} />
            )}
            {thumbnailLoading ? (
              <View style={styles.previewLoading}>
                <ActivityIndicator size="small" color="#fff" />
              </View>
            ) : null}
            <View style={styles.previewTimestampContainer}>
              <Text style={styles.previewTimestamp}>
                {(() => {
                  const formattedPreview = formatTime({
                    duration,
                    time: previewTime,
                    showDuration,
                    showHours,
                    showTimeRemaining: false,
                  });
                  if (
                    seekOrigin.current !== undefined &&
                    Math.abs(previewTime - seekOrigin.current) >= 1
                  ) {
                    const diff = Math.round(previewTime - seekOrigin.current);
                    const diffSign = diff > 0 ? '+' : '-';
                    const absDiff = Math.abs(diff);
                    const diffFormatted = formatTime({
                      duration: absDiff,
                      time: absDiff,
                      showDuration: false,
                      showHours: absDiff >= 3600,
                      showTimeRemaining: false,
                    });
                    return `${formattedPreview} (${diffSign}${diffFormatted})`;
                  }
                  return formattedPreview;
                })()}
              </Text>
            </View>
          </View>
        ) : null}
        <View
          style={[
            styles.track,
            {
              height: trackHeight,
              borderRadius: trackHeight / 2,
              backgroundColor: 'rgba(255, 255, 255, 0.22)',
            },
          ]}
          onLayout={event => {
            const width = event.nativeEvent.layout.width;
            if (width > 0 && Math.abs(width - trackWidth) > 1) {
              setTrackWidth(width);
              setSeekerWidth(width);
            }
          }}
          pointerEvents="none">
          <View
            style={{
              width: cachedPosition,
              backgroundColor: 'rgba(255, 255, 255, 0.46)',
              height: trackHeight,
              position: 'absolute',
              top: 0,
              borderRadius: trackHeight / 2,
            }}
            pointerEvents="none"
          />
          <View
            style={[
              styles.fill,
              {
                width: seekerFillWidth,
                height: trackHeight,
                borderRadius: trackHeight / 2,
                backgroundColor: accentColor,
              },
            ]}
            pointerEvents="none"
          />
          {duration > 0 && trackWidth > 0 && skips && skips.length > 0
            ? skips.map((skip, idx) => {
                const gaps = [];
                if (skip.from > 0 && skip.from < duration) {
                  const leftPos = (skip.from / duration) * trackWidth;
                  gaps.push(
                    <View
                      key={`skip-from-${idx}-${skip.from}`}
                      style={{
                        position: 'absolute',
                        left: Math.max(0, leftPos - 1.5 * size),
                        top: 0,
                        width: 3 * size,
                        height: trackHeight,
                        backgroundColor: 'rgba(12, 16, 24, 0.86)',
                        zIndex: 3,
                      }}
                      pointerEvents="none"
                    />,
                  );
                }
                if (skip.to > 0 && skip.to < duration) {
                  const leftPos = (skip.to / duration) * trackWidth;
                  gaps.push(
                    <View
                      key={`skip-to-${idx}-${skip.to}`}
                      style={{
                        position: 'absolute',
                        left: Math.max(0, leftPos - 1.5 * size),
                        top: 0,
                        width: 3 * size,
                        height: trackHeight,
                        backgroundColor: 'rgba(12, 16, 24, 0.86)',
                        zIndex: 3,
                      }}
                      pointerEvents="none"
                    />,
                  );
                }
                return gaps;
              })
            : null}
        </View>
        {seeking && snapPosition !== null ? (
          <View
            style={[
              styles.snapMarker,
              {
                left: snapPosition - 1.25 * size,
                top: 6 * size,
                width: 2.5 * size,
                height: 16 * size,
                borderRadius: 999,
              },
            ]}
            pointerEvents="none"
          />
        ) : null}
        <View
          style={[
            styles.handle,
            {
              left: seekerPosition,
              top: 0,
              marginLeft: -(handleBoxSize / 2),
              width: handleBoxSize,
              height: containerHeight,
            },
          ]}
          pointerEvents="none">
          <View
            style={[
              styles.circleHalo,
              {
                width: thumbHaloSize,
                height: thumbHaloSize,
                backgroundColor: seeking
                  ? 'rgba(255, 255, 255, 0.28)'
                  : 'rgba(255, 255, 255, 0.16)',
              },
            ]}>
            <View
              style={[
                styles.circle,
                {
                  backgroundColor: accentColor,
                  width: thumbCoreSize,
                  height: thumbCoreSize,
                  borderWidth: (seeking ? 2 : 1.5) * size,
                  shadowColor: accentColor,
                  shadowOpacity: seeking ? 0.8 : 0.55,
                  shadowRadius: seeking ? 10 : 6,
                  shadowOffset: {width: 0, height: 0},
                },
              ]}
              pointerEvents="none"
            />
          </View>
        </View>
      </View>
      {!live && <Pressable
        hitSlop={12}
        focusable={!Platform.isTV}
        accessibilityRole="button"
        accessibilityLabel={
          showTimeRemaining ? 'Show total duration' : 'Show remaining time'
        }
        style={styles.timePill}
        onPress={() => {
          toggleTimer();
          resetControlTimeout();
        }}>
        <Text style={timestampStyle}>
          {formatTime({
            duration,
            time: showTimeRemaining
              ? Math.max(0, duration - (time ?? 0))
              : duration,
            showDuration,
            showHours,
            showTimeRemaining,
          })}
        </Text>
      </Pressable>}
    </View>
  );
};
