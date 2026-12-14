import React from 'react';
import {View, type ViewProps} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {isTV} from '../../lib/tv';

// Apply safe insets deterministically via useSafeAreaInsets so tab/stack
// screens never overlap the status bar on first render or tab switches.
const ScreenSafeArea = ({
  style,
  className,
  children,
  ...props
}: ViewProps & {className?: string}) => {
  const insets = useSafeAreaInsets();
  const safeStyle = isTV
    ? undefined
    : {
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      };
  return (
    <View style={[{flex: 1}, safeStyle]}>
      <View {...props} className={className} style={[{flex: 1}, style]}>
        {children}
      </View>
    </View>
  );
};

export default ScreenSafeArea;
