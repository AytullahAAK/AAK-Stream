import React, {useEffect, useRef, useState} from 'react';
import {BackHandler, Image, Pressable, Text, View} from 'react-native';
import {isTV} from '../lib/tv/constants';
import {TVFocusGuide} from './tv';
import {readableOnColor} from '../theme/seeds';

interface AutoNextOverlayProps {
  seconds: number;
  focusColor: string;
  nextTitle?: string;
  posterUri?: string;
  onPlayNow: () => void;
  onCancel: () => void;
}

// Counts down while mounted and starts the next episode at zero. Unmounting
// cancels the countdown, so the parent controls it by rendering it or not.
const AutoNextOverlay = ({
  seconds,
  focusColor,
  nextTitle,
  posterUri,
  onPlayNow,
  onCancel,
}: AutoNextOverlayProps) => {
  const [remaining, setRemaining] = useState(seconds);
  const onPlayNowRef = useRef(onPlayNow);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onPlayNowRef.current = onPlayNow;
  }, [onPlayNow]);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    const interval = setInterval(() => {
      setRemaining(previous => Math.max(0, previous - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (remaining === 0) {
      onPlayNowRef.current();
    }
  }, [remaining]);

  // Back dismisses the countdown before it leaves the player.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onCancelRef.current();
        return true;
      },
    );
    return () => subscription.remove();
  }, []);

  const progressRatio =
    seconds > 0 ? Math.max(0, Math.min(1, (seconds - remaining) / seconds)) : 1;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: 'rgba(13, 16, 24, 0.88)',
        borderColor: 'rgba(255, 255, 255, 0.22)',
        borderWidth: 1,
        borderRadius: 20,
        overflow: 'hidden',
        width: 296,
        maxWidth: '100%',
        shadowColor: '#000',
        shadowOpacity: 0.45,
        shadowRadius: 18,
        shadowOffset: {width: 0, height: 8},
      }}>
      <View style={{paddingVertical: 13, paddingHorizontal: 14, gap: 11}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 11}}>
          {posterUri ? (
            <Image
              source={{uri: posterUri}}
              resizeMode="cover"
              style={{
                width: 68,
                height: 44,
                borderRadius: 10,
                backgroundColor: 'rgba(255,255,255,0.08)',
              }}
            />
          ) : null}
          <View style={{flex: 1, minWidth: 0}}>
            <Text
              style={{
                color: 'rgba(245, 243, 238, 0.68)',
                fontWeight: '700',
                fontSize: 11,
                letterSpacing: 0.4,
                textTransform: 'uppercase',
              }}>
              {`Next episode in ${remaining}s`}
            </Text>
            {nextTitle ? (
              <Text
                numberOfLines={1}
                style={{
                  color: '#F5F3EE',
                  fontWeight: '700',
                  fontSize: 13.5,
                  marginTop: 2,
                }}>
                {nextTitle}
              </Text>
            ) : null}
          </View>
        </View>
        <TVFocusGuide
          trapFocusLeft
          trapFocusRight
          trapFocusUp
          trapFocusDown
          style={{flexDirection: 'row', gap: 8}}>
          <OverlayButton
            label="Play now"
            focusColor={focusColor}
            primary
            preferredFocus
            onPress={onPlayNow}
          />
          <OverlayButton
            label="Cancel"
            focusColor={focusColor}
            onPress={onCancel}
          />
        </TVFocusGuide>
      </View>
      <View
        style={{
          height: 3,
          width: '100%',
          backgroundColor: 'rgba(255, 255, 255, 0.14)',
        }}>
        <View
          style={{
            height: '100%',
            width: `${Math.round(progressRatio * 100)}%`,
            backgroundColor: focusColor,
          }}
        />
      </View>
    </View>
  );
};

const OverlayButton = ({
  label,
  focusColor,
  primary = false,
  preferredFocus = false,
  onPress,
}: {
  label: string;
  focusColor: string;
  primary?: boolean;
  preferredFocus?: boolean;
  onPress: () => void;
}) => {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      focusable
      isTVSelectable
      hasTVPreferredFocus={isTV && preferredFocus}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}>
      <View
        style={{
          backgroundColor: primary ? focusColor : 'rgba(255, 255, 255, 0.10)',
          borderColor: focused
            ? '#FFFFFF'
            : primary
              ? 'transparent'
              : 'rgba(255, 255, 255, 0.16)',
          borderWidth: focused ? 2 : 1,
          borderRadius: 999,
          paddingVertical: 7,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
        }}>
        <Text
          numberOfLines={1}
          style={{
            color: primary ? readableOnColor(focusColor) : '#F5F3EE',
            fontWeight: '700',
            fontSize: 12.5,
          }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
};

export default AutoNextOverlay;
