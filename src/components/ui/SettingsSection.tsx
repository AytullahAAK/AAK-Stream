import React, {ReactNode} from 'react';
import {View} from 'react-native';
import Surface from './Surface';
import AppText from './Text';
import {isTV} from '../../lib/tv';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isColorDark} from '../../theme/tokens';

interface SettingsSectionProps {
  title: string;
  children: ReactNode;
  headerAction?: ReactNode;
}

/** Stock Android 15 Pixel-style grouped settings card with tonal title header. */
const SettingsSection = ({title, children, headerAction}: SettingsSectionProps) => {
  const colors = useM3Colors();
  const isDark = isColorDark(colors?.background || colors?.surface);

  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center justify-between px-2">
        <AppText
          role="titleSmall"
          style={{color: colors?.primary ?? colors?.onSurfaceVariant}}>
          {title}
        </AppText>
        {headerAction}
      </View>
      <Surface
        level={isDark ? 'low' : 'lowest'}
        className={isTV ? undefined : 'overflow-hidden'}>
        {children}
      </Surface>
    </View>
  );
};

export default SettingsSection;
