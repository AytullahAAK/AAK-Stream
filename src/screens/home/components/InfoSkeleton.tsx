import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {Pressable, View} from 'react-native';
import SkeletonLoader from '../../../components/Skeleton';
import {TVFocusable} from '../../../components/tv';
import {isTV} from '../../../lib/tv/constants';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../../theme/tokens';

const InfoSkeleton = ({onBack}: {onBack: () => void}) => {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const backButtonStyle = {
    borderRadius: 22,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: 'center' as const,
    height: 44,
    justifyContent: 'center' as const,
    left: 16,
    overflow: 'hidden' as const,
    position: 'absolute' as const,
    top: isTV ? 36 : insets.top + 12,
    width: 44,
  };

  return (
    <View style={{backgroundColor: 'transparent', flex: 1}}>
      <SkeletonLoader
        show
        height={340}
        width="100%"
        marginVertical={0}
        style={{borderRadius: 0}}
      />
      {isTV ? (
        <TVFocusable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hasTVPreferredFocus={true}
          borderRadius={22}
          onPress={onBack}
          style={backButtonStyle}>
          <MaterialCommunityIcons name="arrow-left" color={colors.onSurface} size={24} />
        </TVFocusable>
      ) : (
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={4}
          android_ripple={{
            color: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.10)',
            borderless: true,
          }}
          onPress={onBack}
          style={backButtonStyle}>
          <MaterialCommunityIcons name="arrow-left" color={colors.onSurface} size={24} />
        </Pressable>
      )}
      <View style={{gap: 14, paddingHorizontal: 20, paddingTop: 22}}>
        <SkeletonLoader show height={38} width={190} marginVertical={0} />
        <View style={{flexDirection: 'row', gap: 8}}>
          <SkeletonLoader show height={28} width={62} marginVertical={0} />
          <SkeletonLoader show height={28} width={78} marginVertical={0} />
          <SkeletonLoader show height={28} width={54} marginVertical={0} />
        </View>
        <SkeletonLoader show height={24} width={130} marginVertical={4} />
        <SkeletonLoader show height={18} width="100%" marginVertical={0} />
        <SkeletonLoader show height={18} width="92%" marginVertical={0} />
        <SkeletonLoader show height={18} width="76%" marginVertical={0} />
        <SkeletonLoader show height={28} width={120} marginVertical={10} />
        <SkeletonLoader show height={72} width="100%" marginVertical={0} />
      </View>
    </View>
  );
};

export default InfoSkeleton;
