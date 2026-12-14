import type {PlayerControlStyle} from '../../../lib/player/controlStyle';
import React, {memo} from 'react';
import {
  StyleSheet,
  View,
  GestureResponderHandlers,
  type LayoutChangeEvent,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Volume} from './Volume';
import {Back} from './Back';
import {NullControl} from './NullControl';
// import {styles} from './styles';
import type {VideoAnimations} from '../types';
import {Title} from './Title';

interface TopControlProps {
  title: {primary: string; secondary?: string};
  headerStatus?: string;
  headerRightInset?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  controlScale?: number;
  controlAppearance?: PlayerControlStyle;
  showControls: boolean;
  panHandlers: GestureResponderHandlers;
  animations: VideoAnimations;
  disableBack: boolean;
  disableVolume: boolean;
  volumeFillWidth: number;
  volumeTrackWidth: number;
  volumePosition: number;
  onBack: () => void;
  resetControlTimeout: () => void;
  portrait?: boolean;
}

export const TopControls = memo(
  ({
    title,
    headerStatus,
    headerRightInset = 0,
    onLayout,
    controlScale = 1,
    controlAppearance,
    showControls,
    panHandlers,
    animations: {AnimatedView, controlsOpacity, topControl},
    disableBack,
    disableVolume,
    volumeFillWidth,
    volumePosition,
    volumeTrackWidth,
    onBack,
    resetControlTimeout,
    portrait = false,
  }: TopControlProps) => {
    const backControl = disableBack ? (
      <NullControl />
    ) : (
      <Back
        scale={controlScale}
        showControls={showControls}
        onBack={onBack}
        resetControlTimeout={resetControlTimeout}
      />
    );

    const volumeControl = disableVolume ? (
      <NullControl />
    ) : (
      <Volume
        volumeFillWidth={volumeFillWidth}
        volumeTrackWidth={volumeTrackWidth}
        volumePosition={volumePosition}
        volumePanHandlers={panHandlers}
      />
    );

    const titleBackground = controlAppearance?.titleBackground;
    const insets = useSafeAreaInsets();
    const horizontalInset = Math.max(0, insets.left, insets.right);
    const topInset = portrait ? Math.max(12, insets.top + 4) : 12;
    return (
      <AnimatedView
        pointerEvents={showControls ? 'box-none' : 'none'}
        style={[_styles.top, controlsOpacity, topControl]}>
        <View
          onLayout={onLayout}
          style={[
            _styles.topControlGroup,
            {marginTop: topInset},
            horizontalInset > 0 && {paddingHorizontal: horizontalInset},
          ]}>
          <View style={[_styles.sideControl, {marginRight: portrait ? 0 : Math.max(0, headerRightInset - 28)}]}>
            <View collapsable={false} testID="player-title-background" style={[
              {flexDirection: 'row', alignItems: 'center', flexShrink: 1, maxWidth: '100%'},
              titleBackground && {
                borderRadius: 28 * controlScale,
                overflow: 'hidden',
                paddingLeft: 10 * controlScale,
                paddingRight: 22 * controlScale,
                paddingVertical: 4 * controlScale,
                backgroundColor: `rgba(0,0,0,${controlAppearance.backgroundOpacity})`,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.12)',
              },
            ]}>
              {backControl}
              <Title {...title} status={headerStatus} scale={controlScale} />
            </View>
          </View>
          <View style={_styles.pullRight}>{volumeControl}</View>
        </View>
      </AnimatedView>
    );
  },
);

const _styles = StyleSheet.create({
  pullRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-start',
  },
  topControlGroup: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
    margin: 12,
    marginTop: 12,
    marginBottom: 18,
  },
  sideControl: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
});
