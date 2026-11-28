import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import SkeletonLoader from './Skeleton';

// Downloads use the shared native shimmer; season placeholders remain static.
const EpisodeListSkeleton = ({downloaded = false}: {downloaded?: boolean}) => {
  const colors = useM3Colors();
  const {glass} = getThemeFromColors(colors);
  const fill = colors.surfaceContainerHighest;
  if (downloaded) {
    const block = (width: number | string, height: number, radius: number) => (
      <SkeletonLoader
        width={width}
        height={height}
        marginVertical={0}
        baseColor={colors.surfaceContainerHighest}
        highlightColor={colors.outlineVariant}
        style={{borderRadius: radius}}
      />
    );
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Checking downloaded files"
        accessibilityState={{busy: true}}>
        {[0, 1, 2].map(index => (
          <View key={index} style={[styles.row, {marginBottom: 12}]}>
            <View
              style={[
                styles.card,
                {
                  height: 68,
                  borderWidth: 1,
                  borderRadius: 20,
                  paddingHorizontal: 16,
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: glass.border,
                },
              ]}>
              {block(84, 48, 10)}
              <View style={styles.text}>
                {block('78%', 16, 4)}
                <View style={{marginTop: 8}}>{block('56%', 12, 4)}</View>
              </View>
            </View>
            {block(64, 64, 20)}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading episodes"
      accessibilityState={{busy: true}}>
      {[0, 1, 2].map(index => (
        <View key={index} style={[styles.row, {marginVertical: 6}]}>
          <View
            style={[
              styles.card,
              {
                height: 82,
                borderRadius: 18,
                paddingHorizontal: 12,
                backgroundColor: colors.surfaceContainerLow,
                borderColor: glass.border,
              },
            ]}>
            <View
              style={{
                width: 110,
                height: 62,
                borderRadius: 10,
                backgroundColor: fill,
              }}
            />
            <View style={styles.text}>
              <View
                style={{
                  width: '78%',
                  height: 16,
                  borderRadius: 4,
                  backgroundColor: fill,
                }}
              />
              <View
                style={{
                  width: '56%',
                  height: 12,
                  marginTop: 8,
                  borderRadius: 4,
                  backgroundColor: fill,
                }}
              />
            </View>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: fill,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
};
const styles = StyleSheet.create({
  row: {width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8},
  card: {flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1},
  text: {flex: 1, minWidth: 0, marginHorizontal: 12},
});
export default React.memo(EpisodeListSkeleton);
