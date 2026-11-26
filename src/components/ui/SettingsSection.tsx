import React, {ReactNode} from 'react';
import {View} from 'react-native';
import Surface from './Surface';
import AppText from './Text';
import {isTV} from '../../lib/tv';

interface SettingsSectionProps {
  title: string;
  children: ReactNode;
  headerAction?: ReactNode;
}

const SettingsSection = ({title, children, headerAction}: SettingsSectionProps) => (
  <View className="mb-6">
    <View className="mb-2.5 flex-row items-center justify-between px-1">
      <AppText
        role="labelMediumEmphasized"
        className="text-m3-on-surface-variant"
        style={{letterSpacing: 0.9, textTransform: 'uppercase'}}>
        {title}
      </AppText>
      {headerAction}
    </View>
    <Surface level="low" className={isTV ? undefined : 'overflow-hidden'}>
      {children}
    </Surface>
  </View>
);

export default SettingsSection;
