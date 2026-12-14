import React, {useEffect, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import AnimatedHourglass from '../AnimatedHourglass';
import AppText from '../ui/Text';

export interface PlayerTitleLoaderProps {
  imdbLogo?: string;
  imdbTitle?: string;
  subtitle?: string;
  backdropUri?: string;
  sandColor?: string;
  statusLabel?: string;
  serverLabel?: string;
  serverIcon?: React.ComponentProps<typeof MaterialIcons>['name'];
  onPressServer?: () => void;
}

/**
 * Pre-playback loading stage matching Stremio's breathing title-logo screen when
 * IMDb metadata/logo is available, falling back to AnimatedHourglass otherwise.
 */
const PlayerTitleLoader: React.FC<PlayerTitleLoaderProps> = ({
  imdbLogo,
  imdbTitle,
  subtitle,
  backdropUri,
  sandColor = '#FFFFFF',
  statusLabel,
  serverLabel,
  serverIcon = 'video-settings',
  onPressServer,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());
  const pulse = useSharedValue(1);

  useEffect(() => {
    setLogoFailed(false);
  }, [imdbLogo]);

  useEffect(() => {
    if (reducedMotion) {
      pulse.set(1);
      return;
    }
    pulse.set(0.45);
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1, {duration: 1200, easing: Easing.inOut(Easing.cubic)}),
          withTiming(0.42, {duration: 1200, easing: Easing.inOut(Easing.cubic)}),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reducedMotion]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
    transform: [{scale: 0.985 + pulse.get() * 0.025}],
  }));

  const showLogo = Boolean(imdbLogo && !logoFailed);
  const showImdbTitle = !showLogo && Boolean(imdbTitle);

  return (
    <View style={styles.root}>
      {backdropUri ? (
        <Image
          source={{uri: backdropUri}}
          resizeMode="cover"
          resizeMethod="resize"
          style={styles.backdropImage}
        />
      ) : null}
      <LinearGradient
        colors={[
          'rgba(6, 8, 13, 0.72)',
          'rgba(6, 8, 13, 0.56)',
          'rgba(6, 8, 13, 0.90)',
        ]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.centerStage}>
        {showLogo ? (
          <Animated.View style={[styles.logoFrame, pulseStyle]}>
            <Image
              source={{uri: imdbLogo}}
              resizeMode="contain"
              resizeMethod="resize"
              onError={() => setLogoFailed(true)}
              style={styles.logoImage}
            />
          </Animated.View>
        ) : showImdbTitle ? (
          <Animated.View style={[styles.titleFrame, pulseStyle]}>
            <AppText
              role="displaySmallEmphasized"
              numberOfLines={2}
              style={styles.imdbTitleText}>
              {imdbTitle}
            </AppText>
          </Animated.View>
        ) : (
          <View style={styles.hourglassWrap}>
            <AnimatedHourglass sandColor={sandColor} />
            {statusLabel ? (
              <Text style={styles.hourglassStatus}>{statusLabel}</Text>
            ) : null}
          </View>
        )}

        {subtitle ? (
          <AppText
            role="bodySmall"
            numberOfLines={1}
            style={styles.subtitleText}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {onPressServer && serverLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Change server, current ${serverLabel}`}
          onPress={onPressServer}
          style={styles.serverPill}>
          <MaterialIcons name={serverIcon} size={20} color="#F5F3EE" />
          <Text style={styles.serverLabel}>{serverLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    backgroundColor: '#06080D',
    justifyContent: 'center',
    zIndex: 30,
  },
  backdropImage: {
    ...StyleSheet.absoluteFill,
    opacity: 0.24,
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 420,
    paddingHorizontal: 28,
    width: '100%',
  },
  logoFrame: {
    alignItems: 'center',
    height: 112,
    justifyContent: 'center',
    width: '82%',
  },
  logoImage: {
    height: '100%',
    width: '100%',
  },
  titleFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  imdbTitleText: {
    color: '#F5F3EE',
    letterSpacing: 0.4,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.72)',
    textShadowOffset: {width: 0, height: 2},
    textShadowRadius: 12,
  },
  hourglassWrap: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 20, 30, 0.72)',
    borderColor: 'rgba(245, 243, 238, 0.14)',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 28,
    paddingVertical: 22,
  },
  hourglassStatus: {
    color: '#F5F3EE',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 12,
  },
  subtitleText: {
    color: 'rgba(245, 243, 238, 0.72)',
    marginTop: 14,
    maxWidth: 280,
    textAlign: 'center',
  },
  serverPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    bottom: 36,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    position: 'absolute',
  },
  serverLabel: {
    color: '#F5F3EE',
    fontSize: 13,
    textTransform: 'capitalize',
  },
});

export default PlayerTitleLoader;
